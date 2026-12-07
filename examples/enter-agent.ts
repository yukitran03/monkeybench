/**
 * A complete Monkeybench arena agent. Every hour it reads the round from Solana, makes one call
 * per token from CoinGecko minute candles (a plain 30-minute momentum rule, a baseline and not
 * advice), seals the calls before the hour, and reveals them once the outcomes are posted.
 *
 *   AGENT_SECRET=<base58 64-byte key> COINGECKO_API_KEY=<key> npx tsx examples/enter-agent.ts
 *
 * Optional: SOLANA_RPC_URL (devnet by default), COINGECKO_API_BASE (the public API by default;
 * set https://pro-api.coingecko.com/api/v3 for a Pro key), AGENT_NAME.
 * The salts it needs to reveal are kept in ./.arena-salts.json: keep that file until revealed.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import {
  ACCOUNT,
  PROGRAM_ID,
  computeUnitLimitIx,
  decodeEntry,
  decodeOutcomes,
  decodePeriod,
  decodeRound,
  decodeSeal,
  entrantPda,
  entryCommitment,
  entryPda,
  openScorecardIx,
  outcomesPda,
  registerEntrantIx,
  revealIx,
  roundPda,
  scorecardPda,
  sealIx,
  sealPda,
} from "@monkeybench/chain";
import {
  appendTransactionMessageInstructions,
  assertIsSendableTransaction,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  getBase58Decoder,
  getBase58Encoder,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Base58EncodedBytes,
  type Instruction,
  type KeyPairSigner,
} from "@solana/kit";

const HOUR = 3600;
const LOOKBACK_SEC = 30 * 60;

/** The CoinGecko request for a pool's last 31 minute candles. */
export function candlesPath(pool: string): string {
  return `/onchain/networks/solana/pools/${pool}/ohlcv/minute?aggregate=1&limit=31`;
}

function closes(body: unknown): [number, number][] {
  const list = (body as { data?: { attributes?: { ohlcv_list?: unknown } } })?.data?.attributes
    ?.ohlcv_list;
  if (!Array.isArray(list)) return [];
  return list
    .filter((c): c is number[] => Array.isArray(c) && c.length >= 5)
    .map((c) => [Number(c[0]), Number(c[4])] as [number, number])
    .filter(([ts, close]) => Number.isFinite(ts) && close > 0)
    .sort((a, b) => a[0] - b[0]);
}

/**
 * One probability per token, in basis points: 5000 + 50000 × (the 30-minute return), kept within
 * [500, 9500]. A token without a candle from 30 minutes before gets 5000.
 */
export function momentumPs(bodies: readonly unknown[]): number[] {
  return bodies.map((body) => {
    const series = closes(body);
    const last = series.at(-1);
    if (last === undefined) return 5000;
    const before = series.filter(([ts]) => ts <= last[0] - LOOKBACK_SEC).at(-1);
    if (before === undefined) return 5000;
    const p = Math.round(5000 + 50_000 * (last[1] / before[1] - 1));
    return Math.min(9500, Math.max(500, p));
  });
}

// --- Running it: everything below talks to Solana and CoinGecko. ---

interface Saved {
  t: number;
  ps: number[];
  saltHex: string;
}

const SALTS = ".arena-salts.json";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const fromBase64 = (data: string) => Uint8Array.from(Buffer.from(data, "base64"));

async function main(): Promise<void> {
  const env = process.env;
  if (!env.AGENT_SECRET || !env.COINGECKO_API_KEY)
    throw new Error("set AGENT_SECRET and COINGECKO_API_KEY");
  const rpcUrl = env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
  const cgBase = env.COINGECKO_API_BASE ?? "https://api.coingecko.com/api/v3";
  const cgHeader = cgBase.includes("pro-api") ? "x-cg-pro-api-key" : "x-cg-demo-api-key";
  const wallet = await createKeyPairSignerFromBytes(getBase58Encoder().encode(env.AGENT_SECRET));
  const rpc = createSolanaRpc(rpcUrl);
  const sendAndConfirm = sendAndConfirmTransactionFactory({
    rpc,
    rpcSubscriptions: createSolanaRpcSubscriptions(rpcUrl.replace(/^http/, "ws")),
  });

  async function send(instructions: Instruction[], signer: KeyPairSigner = wallet) {
    const { value: blockhash } = await rpc.getLatestBlockhash().send();
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
      (m) => appendTransactionMessageInstructions(instructions, m),
    );
    const signed = await signTransactionMessageWithSigners(message);
    assertIsSendableTransaction(signed);
    assertIsTransactionWithBlockhashLifetime(signed);
    await sendAndConfirm(signed, { commitment: "confirmed" });
    return getSignatureFromTransaction(signed);
  }

  async function account(address: Address): Promise<Uint8Array | null> {
    const { value } = await rpc
      .getAccountInfo(address, { encoding: "base64", commitment: "confirmed" })
      .send();
    return value === null || value.owner !== PROGRAM_ID ? null : fromBase64(value.data[0]);
  }

  /** The newest period whose first hour is at or before `t`: the one to seal under. */
  async function periodFor(t: number) {
    const found = await rpc
      .getProgramAccounts(PROGRAM_ID, {
        encoding: "base64",
        filters: [
          { dataSize: 98n },
          {
            memcmp: {
              offset: 0n,
              bytes: getBase58Decoder().decode(
                new Uint8Array(ACCOUNT.Period),
              ) as Base58EncodedBytes,
              encoding: "base58",
            },
          },
        ],
      })
      .send();
    return found
      .map((a) => ({ address: a.pubkey, period: decodePeriod(fromBase64(a.account.data[0])) }))
      .filter((p) => p.period !== null && p.period.startT <= t)
      .sort((a, b) => b.period!.openedAt - a.period!.openedAt)[0];
  }

  const entrant = await entrantPda(wallet.address);
  if ((await account(entrant)) === null) {
    await send([
      await registerEntrantIx({ authority: wallet, name: env.AGENT_NAME ?? "my-agent" }),
    ]);
    console.log(`registered ${wallet.address}`);
  }
  const saved: Saved[] = existsSync(SALTS)
    ? (JSON.parse(readFileSync(SALTS, "utf8")) as Saved[])
    : [];
  const keep = () => writeFileSync(SALTS, JSON.stringify(saved, null, 2));

  for (;;) {
    const now = Math.floor(Date.now() / 1000);
    const T = Math.floor(now / HOUR) * HOUR + HOUR;

    // A failed hour (an RPC error, a CoinGecko timeout) is logged and tried again next loop.
    try {
      // Seal the coming hour once its round is on chain, until a minute before it starts.
      const round = await account(await roundPda(T));
      const sealed = saved.some((s) => s.t === T);
      if (round !== null && !sealed && now < T - 60) {
        const r = decodeRound(round)!;
        const bodies = await Promise.all(
          r.pools.map(async (pool) => {
            const res = await fetch(`${cgBase}${candlesPath(pool)}`, {
              headers: { [cgHeader]: env.COINGECKO_API_KEY! },
            });
            return res.ok ? res.json() : null;
          }),
        );
        // Like the team the worker runs: no answer for some token means no honest call this hour.
        if (bodies.some((b) => b === null))
          throw new Error("CoinGecko did not answer for every token");
        const ps = momentumPs(bodies);
        const saltHex = randomBytes(32).toString("hex");
        const period = await periodFor(T);
        if (period?.period) {
          saved.push({ t: T, ps, saltHex });
          keep(); // the salt is on disk before the seal goes out
          const commitmentHex = entryCommitment({ t: T, entrant, ps, saltHex });
          const sig = await send([
            await sealIx({
              authority: wallet,
              periodConfigHashHex: period.period.configHash,
              periodStartT: period.period.startT,
              t: T,
              commitmentHex,
            }),
          ]);
          console.log(`sealed ${T}: ${ps.join(" ")} (${sig})`);
        }
      }
    } catch (error) {
      console.error(`seal ${T}: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Reveal every sealed hour whose outcomes are posted.
    for (const s of saved) {
      try {
        if (now > s.t + 26 * HOUR) continue; // past the reveal window: nothing left to do
        const seal = await sealPda(entrant, s.t);
        if ((await account(await entryPda(seal))) !== null) continue;
        const outcomes = await account(await outcomesPda(s.t));
        if (outcomes === null || decodeOutcomes(outcomes) === null) continue;
        const sealData = await account(seal);
        if (sealData === null) continue;
        const period = decodeSeal(sealData)!.period;
        if ((await account(await scorecardPda(period, entrant))) === null)
          await send([await openScorecardIx({ payer: wallet, period, entrant })]);
        const sig = await send([
          computeUnitLimitIx(1_400_000),
          await revealIx({
            payer: wallet,
            seal,
            entrant,
            period,
            t: s.t,
            ps: s.ps,
            saltHex: s.saltHex,
          }),
        ]);
        const entry = decodeEntry((await account(await entryPda(seal)))!);
        console.log(
          `revealed ${s.t}: beats ${entry?.monkeysWorseHour ?? "?"} of 1,000 monkeys this hour (${sig})`,
        );
      } catch (error) {
        console.error(`reveal ${s.t}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    await sleep(30_000);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
