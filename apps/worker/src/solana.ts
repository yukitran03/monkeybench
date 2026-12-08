import {
  ACCOUNT,
  ADMIN,
  PROGRAM_ID,
  USDC_DEVNET,
  cardView,
  computeUnitLimitIx,
  decodeEntrant,
  decodeEntry,
  decodeOutcomes,
  decodePeriod,
  decodeRound,
  decodeScorecard,
  decodeSeal,
  decodeSettlement,
  entrantPda,
  entryPda,
  forfeitIx,
  openPeriodIx,
  openRoundIx,
  openScorecardIx,
  outcomesPda,
  periodPda,
  postOutcomesIx,
  registerEntrantIx,
  revealIx,
  roundPda,
  scorecardPda,
  sealIx,
  sealPda,
  settleIx,
  settlementPda,
} from "@monkeybench/chain";
import { getAddMemoInstruction } from "@solana-program/memo";
import { getTransferSolInstruction } from "@solana-program/system";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import {
  address,
  getBase58Decoder,
  lamports,
  type Base58EncodedBytes,
  type KeyPairSigner,
  appendTransactionMessageInstructions,
  assertIsSendableTransaction,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  getBase58Encoder,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
} from "@solana/kit";
import type { Solana } from "./ctx";
import { deriveHouseAgent, teamName } from "./house-agents";
import { retryOnTooManyRequests } from "./rpc-retry";
import { sendOnce } from "./send-once";

/** A team wallet is topped up from the committer when it falls under 0.03 SOL, by 0.1 SOL. */
const TEAM_MIN_LAMPORTS = 30_000_000n;
const TEAM_TOP_UP_LAMPORTS = 100_000_000n;
/**
 * The committer never pays an outside team's scorecard rent (about 0.057 SOL) below this balance,
 * so a crowd of throwaway wallets that seal and never reveal cannot drain the wallet that runs
 * the hours. Their forfeits wait until the balance is back up.
 */
const FORFEIT_RESERVE_LAMPORTS = 2_000_000_000n;
/** A reveal runs 1,000 monkeys. */
const REVEAL_COMPUTE_UNITS = 1_400_000;

/** getProgramAccounts filters for the Seal accounts of hour `t` (t sits at offset 72). */
export function sealFilters(t: number) {
  const tBytes = new Uint8Array(8);
  new DataView(tBytes.buffer).setBigInt64(0, BigInt(t), true);
  const b58 = (bytes: Uint8Array) => getBase58Decoder().decode(bytes) as Base58EncodedBytes;
  return [
    { dataSize: 129n },
    {
      memcmp: { offset: 0n, bytes: b58(new Uint8Array(ACCOUNT.Seal)), encoding: "base58" as const },
    },
    { memcmp: { offset: 72n, bytes: b58(tBytes), encoding: "base58" as const } },
  ];
}

const MAX_MEMO_BYTES = 200;
const HOUSE_NAME = "monkeybench-house";
const ZERO_HASH = "0".repeat(64);

/** Memos are short printable ASCII, so anyone can read them on an explorer. */
export function validateMemo(text: string): void {
  if (text.length === 0) throw new Error("memo: empty");
  if (!/^[\x20-\x7e]+$/.test(text)) throw new Error("memo: printable ASCII only");
  if (text.length > MAX_MEMO_BYTES) throw new Error(`memo: over ${MAX_MEMO_BYTES} bytes`);
}

export interface SolanaOptions {
  rpcUrl: string;
  /** WebSocket URL; derived from rpcUrl (http→ws) when omitted. */
  wsUrl?: string;
  /** Base58 of the 64-byte secret key (seed ‖ public key), as Phantom and the Solana CLI export it. */
  secret: string;
}

/**
 * The committer on Solana: seals, settles and opens periods in the seal program, each in one
 * transaction with its memo, and waits for `confirmed`.
 */
export async function createSolana(options: SolanaOptions): Promise<Solana> {
  const signer = await createKeyPairSignerFromBytes(getBase58Encoder().encode(options.secret));
  const rpc = createSolanaRpcFromTransport(
    retryOnTooManyRequests(createDefaultRpcTransport({ url: options.rpcUrl })),
  );
  const rpcSubscriptions = createSolanaRpcSubscriptions(
    options.wsUrl ?? options.rpcUrl.replace(/^http/, "ws"),
  );
  const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });

  async function send(instructions: Instruction[], memo: string | null): Promise<string> {
    if (memo !== null) validateMemo(memo);
    const all = memo === null ? instructions : [...instructions, getAddMemoInstruction({ memo })];
    const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions(all, m),
    );
    const signed = await signTransactionMessageWithSigners(message);
    assertIsSendableTransaction(signed);
    assertIsTransactionWithBlockhashLifetime(signed);
    await sendAndConfirm(signed, { commitment: "confirmed" });
    return getSignatureFromTransaction(signed);
  }

  /** Account bytes if the seal program owns the account, else null (absent, or someone else's). */
  async function programData(address: Address): Promise<Uint8Array | null> {
    const { value } = await rpc
      .getAccountInfo(address, { encoding: "base64", commitment: "confirmed" })
      .send();
    if (value === null || value.owner !== PROGRAM_ID) return null;
    return Uint8Array.from(Buffer.from(value.data[0], "base64"));
  }

  /** The oldest signature that touched an address: for these accounts, the one that created it. */
  async function creationSignature(address: Address): Promise<string> {
    const list = await rpc
      .getSignaturesForAddress(address, { limit: 1000, commitment: "confirmed" })
      .send();
    const oldest = list.at(-1);
    if (oldest === undefined) throw new Error(`no transaction found for ${address}`);
    return oldest.signature;
  }

  const teams = new Map<string, Promise<KeyPairSigner>>();
  /** Creates the wallet's devnet USDC account when it has none, paid by the committer. */
  async function ensureUsdcAccount(owner: Address): Promise<void> {
    const [ata] = await findAssociatedTokenPda({
      owner,
      mint: USDC_DEVNET,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
    });
    const { value } = await rpc
      .getAccountInfo(ata, { encoding: "base64", commitment: "confirmed" })
      .send();
    if (value !== null) return;
    await send(
      [
        getCreateAssociatedTokenIdempotentInstruction({
          payer: signer,
          ata,
          owner,
          mint: USDC_DEVNET,
        }),
      ],
      null,
    );
  }

  function teamSigner(team: string): Promise<KeyPairSigner> {
    let found = teams.get(team);
    if (found === undefined) {
      found = deriveHouseAgent(options.secret, team);
      teams.set(team, found);
    }
    return found;
  }

  /** Opens the scorecard of (period, entrant) unless it is there; the committer pays. */
  async function ensureScorecard(period: Address, entrant: Address, reserve = 0n): Promise<void> {
    const at = await scorecardPda(period, entrant);
    if (reserve > 0n && (await programData(at)) === null) {
      const { value } = await rpc.getBalance(signer.address, { commitment: "confirmed" }).send();
      if (value < reserve) throw new Error("the committer is at its reserve: forfeit later");
    }
    await sendOnce({
      what: `the scorecard of ${entrant} in ${period}`,
      existing: async () => ((await programData(at)) === null ? null : true),
      same: () => true,
      creationSignature: async () => "existing",
      send: async () => send([await openScorecardIx({ payer: signer, period, entrant })], null),
    });
  }

  /** The seal at an address, decoded; throws if it is missing. */
  async function sealAt(at: Address) {
    const data = await programData(at);
    const seal = data === null ? null : decodeSeal(data);
    if (seal === null) throw new Error(`no seal at ${at}`);
    return seal;
  }

  return {
    address: signer.address,

    memo: (text) => send([], text),

    async seal({ t, hashHex, period, memo }) {
      const address = await sealPda(await entrantPda(signer.address), t);
      const periodAddress = await periodPda(period.configHash, period.startT);
      return sendOnce({
        what: `the house seal for ${t}`,
        existing: async () => {
          const data = await programData(address);
          return data ? decodeSeal(data) : null;
        },
        same: (found) => found.commitment === hashHex && found.period === periodAddress,
        creationSignature: () => creationSignature(address),
        send: async () => {
          const ix = await sealIx({
            authority: signer,
            periodConfigHashHex: period.configHash,
            periodStartT: period.startT,
            t,
            commitmentHex: hashHex,
          });
          return send([ix], memo);
        },
      });
    },

    async settle({ t, hashHex, memo }) {
      const address = await settlementPda(t);
      return sendOnce({
        what: `the settlement of ${t}`,
        existing: async () => {
          const data = await programData(address);
          return data ? decodeSettlement(data) : null;
        },
        same: (found) => found.outcomesHash === hashHex,
        creationSignature: () => creationSignature(address),
        send: async () =>
          send([await settleIx({ admin: signer, t, outcomesHashHex: hashHex })], memo),
      });
    },

    async openPeriod({ configHash, preregHash, startT, official, memo }) {
      const prereg = preregHash ?? ZERO_HASH;
      const address = await periodPda(configHash, startT);
      return sendOnce({
        what: `the period ${configHash.slice(0, 8)}…@${startT}`,
        existing: async () => {
          const data = await programData(address);
          return data ? decodePeriod(data) : null;
        },
        same: (found) => found.preregHash === prereg && found.official === official,
        creationSignature: () => creationSignature(address),
        send: async () => {
          const ix = await openPeriodIx({
            admin: signer,
            configHashHex: configHash,
            preregHashHex: prereg,
            startT,
            official,
          });
          return send([ix], memo);
        },
      });
    },

    async ensureHouse() {
      const address = await entrantPda(signer.address);
      await sendOnce({
        what: "the house team",
        existing: async () => {
          const data = await programData(address);
          return data ? decodeEntrant(data) : null;
        },
        same: (found) => found.authority === signer.address,
        creationSignature: () => creationSignature(address),
        send: async () =>
          send([await registerEntrantIx({ authority: signer, name: HOUSE_NAME })], null),
      });
    },

    async openRound({ t, tokens, pools, cost, universeHashHex }) {
      const at = await roundPda(t);
      return sendOnce({
        what: `the round of ${t}`,
        existing: async () => {
          const data = await programData(at);
          return data ? decodeRound(data) : null;
        },
        same: (found) => found.universeHash === universeHashHex,
        creationSignature: () => creationSignature(at),
        send: async () => {
          const ix = await openRoundIx({
            admin: signer,
            t,
            tokens: tokens.map((x) => address(x)),
            pools: pools.map((x) => address(x)),
            cost,
            universeHashHex,
          });
          return send([ix], null);
        },
      });
    },

    async teamCard(team, period) {
      const wallet = await teamSigner(team);
      const at = await scorecardPda(
        await periodPda(period.configHash, period.startT),
        await entrantPda(wallet.address),
      );
      const data = await programData(at);
      const card = data === null ? null : decodeScorecard(data);
      if (card === null) return null;
      return {
        hours: card.hours,
        missedHours: card.missedHours,
        percentile: cardView(card).percentile,
      };
    },

    async sealOf(team, t) {
      const wallet = await teamSigner(team);
      const entrant = await entrantPda(wallet.address);
      const data = await programData(await sealPda(entrant, t));
      const seal = data === null ? null : decodeSeal(data);
      return seal === null
        ? null
        : { commitmentHex: seal.commitment, entrant, period: seal.period };
    },

    async roundUniverseHash(t) {
      const data = await programData(await roundPda(t));
      return data === null ? null : (decodeRound(data)?.universeHash ?? null);
    },

    async postOutcomes({ t, entry, exit, voidMask, candlesHashHex }) {
      const at = await outcomesPda(t);
      return sendOnce({
        what: `the outcomes of ${t}`,
        existing: async () => {
          const data = await programData(at);
          return data ? decodeOutcomes(data) : null;
        },
        same: (found) => found.candlesHash === candlesHashHex && found.voidMask === voidMask,
        creationSignature: () => creationSignature(at),
        send: async () =>
          send(
            [
              await postOutcomesIx({
                admin: signer,
                t,
                entry,
                exit,
                voidMask,
                candlesHashHex,
              }),
            ],
            null,
          ),
      });
    },

    async ensureTeam(team) {
      const wallet = await teamSigner(team);
      const { value: balance } = await rpc
        .getBalance(wallet.address, { commitment: "confirmed" })
        .send();
      if (balance < TEAM_MIN_LAMPORTS) {
        await send(
          [
            getTransferSolInstruction({
              source: signer,
              destination: wallet.address,
              amount: lamports(TEAM_TOP_UP_LAMPORTS),
            }),
          ],
          null,
        );
      }
      // The team's USDC account, so buyers can pay it over x402 (the facilitator will not create
      // it). A failure here only fails that hour's sales, so it must not cost the team its seal.
      await ensureUsdcAccount(wallet.address).catch((error: unknown) => {
        console.error(
          `usdc account of ${team}: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
      const at = await entrantPda(wallet.address);
      await sendOnce({
        what: `the team ${team}`,
        existing: async () => {
          const data = await programData(at);
          return data ? decodeEntrant(data) : null;
        },
        same: (found) => found.authority === wallet.address,
        creationSignature: () => creationSignature(at),
        send: async () =>
          send([await registerEntrantIx({ authority: wallet, name: teamName(team) })], null),
      });
      return wallet.address;
    },

    async teamEntrant(team) {
      return entrantPda((await teamSigner(team)).address);
    },

    async sealEntry({ team, t, commitmentHex, period }) {
      const wallet = await teamSigner(team);
      const at = await sealPda(await entrantPda(wallet.address), t);
      const periodAddress = await periodPda(period.configHash, period.startT);
      return sendOnce({
        what: `the seal of ${team} for ${t}`,
        existing: async () => {
          const data = await programData(at);
          return data ? decodeSeal(data) : null;
        },
        same: (found) => found.commitment === commitmentHex && found.period === periodAddress,
        creationSignature: () => creationSignature(at),
        send: async () => {
          const ix = await sealIx({
            authority: wallet,
            periodConfigHashHex: period.configHash,
            periodStartT: period.startT,
            t,
            commitmentHex,
          });
          return send([ix], null);
        },
      });
    },

    async revealEntry({ team, t, ps, saltHex }) {
      const entrant = await entrantPda((await teamSigner(team)).address);
      const sealAddress = await sealPda(entrant, t);
      const seal = await sealAt(sealAddress);
      await ensureScorecard(seal.period, entrant);
      const at = await entryPda(sealAddress);
      return sendOnce({
        what: `the reveal of ${team} for ${t}`,
        existing: async () => {
          const data = await programData(at);
          return data ? decodeEntry(data) : null;
        },
        same: (found) => !found.forfeited,
        creationSignature: () => creationSignature(at),
        send: async () => {
          const ix = await revealIx({
            payer: signer,
            seal: sealAddress,
            entrant,
            period: seal.period,
            t,
            ps,
            saltHex,
          });
          return send([computeUnitLimitIx(REVEAL_COMPUTE_UNITS), ix], null);
        },
      });
    },

    async unrevealedSeals(t) {
      const house = await entrantPda(ADMIN);
      const found = await rpc
        .getProgramAccounts(PROGRAM_ID, {
          encoding: "base64",
          commitment: "confirmed",
          filters: sealFilters(t),
        })
        .send();
      const open: { seal: string; entrant: string; period: string }[] = [];
      for (const account of found) {
        const seal = decodeSeal(Uint8Array.from(Buffer.from(account.account.data[0], "base64")));
        if (seal === null || seal.entrant === house || seal.t !== t) continue;
        if ((await programData(await entryPda(account.pubkey))) !== null) continue;
        open.push({ seal: account.pubkey, entrant: seal.entrant, period: seal.period });
      }
      return open;
    },

    async forfeit({ seal, entrant, period, t }) {
      const sealAddress = address(seal);
      await ensureScorecard(address(period), address(entrant), FORFEIT_RESERVE_LAMPORTS);
      const at = await entryPda(sealAddress);
      return sendOnce({
        what: `the forfeit of ${seal}`,
        existing: async () => {
          const data = await programData(at);
          return data ? decodeEntry(data) : null;
        },
        same: () => true,
        creationSignature: () => creationSignature(at),
        send: async () =>
          send(
            [
              await forfeitIx({
                payer: signer,
                seal: sealAddress,
                entrant: address(entrant),
                period: address(period),
                t,
              }),
            ],
            null,
          ),
      });
    },
  };
}
