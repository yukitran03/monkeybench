import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import {
  ACCOUNT,
  PROGRAM_ID,
  decodePeriod,
  decodeScorecard,
  entryCommitment,
  scorecardPda,
} from "@monkeybench/chain";
import { createRepo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { address, createSolanaRpc, getBase58Decoder, type Base58EncodedBytes } from "@solana/kit";
import { systemClock } from "../src/clock";
import { createCoinGecko } from "../src/coingecko";
import type { Ctx } from "../src/ctx";
import { createSolana } from "../src/solana";
import { postArenaOutcomes, universeHash } from "../src/steps/arena";
import { stepUniverse } from "../src/steps/universe";

// Devnet smoke of the arena through the worker's own code, for one real hour:
//   open     before T: the real CoinGecko universe → open_round; smoke-a and smoke-b seal.
//   settle   after T+65′: CoinGecko candles → post_outcomes; smoke-a reveals.
//   forfeit  a day after the outcomes: smoke-b's reveal must be refused (RevealClosed), then it
//            is forfeited and counted as missed.
//   show     both scorecards.
// The smoke teams keep their own names (smoke-…), so they never pass for house teams.

const STATE = new URL(
  "../../../.superpowers/sdd/2026-12-08-plan-6-arena/smoke-state.json",
  import.meta.url,
);
const TEAMS = ["smoke-a", "smoke-b"];
const HOUR = 3600;

interface State {
  t: number;
  period: string;
  tokens: { token: string; pool: string; c: number }[];
  entries: { team: string; ps: number[]; saltHex: string }[];
}

const env = process.env;
if (!env.COMMITTER_SECRET || !env.COINGECKO_API_KEY)
  throw new Error("run with --env-file holding COMMITTER_SECRET and COINGECKO_API_KEY");
const rpcUrl = env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const solana = await createSolana({ rpcUrl, secret: env.COMMITTER_SECRET });
const repo = createRepo(await createTestDb());
const ctx: Ctx = {
  cfg: {
    COINGECKO_API_KEY: env.COINGECKO_API_KEY,
    DATABASE_URL: "pglite",
    SOLANA_RPC_URL: rpcUrl,
    PORT: 0,
    X402_SELLER_URL: "https://monkeybenchweb-production.up.railway.app",
  },
  cg: createCoinGecko({ apiKey: env.COINGECKO_API_KEY }),
  repo,
  provider: { name: "fake", callJson: async () => ({}) },
  solana,
  clock: systemClock,
  pay: null,
};
const rpc = createSolanaRpc(rpcUrl);
const load = (): State => JSON.parse(readFileSync(STATE, "utf8")) as State;

/** An error with its context and causes as text; Solana errors carry bigints (compute units). */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const json = JSON.stringify(error, (_, v: unknown) => (typeof v === "bigint" ? `${v}` : v));
  return `${error.message} ${json}${error.cause ? ` ${describe(error.cause)}` : ""}`;
}

/** The newest Period on chain whose first hour is at or before t. */
async function periodFor(t: number) {
  const found = await rpc
    .getProgramAccounts(PROGRAM_ID, {
      encoding: "base64",
      filters: [
        { dataSize: 98n },
        {
          memcmp: {
            offset: 0n,
            bytes: getBase58Decoder().decode(new Uint8Array(ACCOUNT.Period)) as Base58EncodedBytes,
            encoding: "base58",
          },
        },
      ],
    })
    .send();
  const best = found
    .map((a) => ({ address: a.pubkey, p: decodePeriod(Buffer.from(a.account.data[0], "base64")) }))
    .filter((x) => x.p !== null && x.p.startT <= t)
    .sort((a, b) => b.p!.openedAt - a.p!.openedAt)[0];
  if (!best) throw new Error(`no period on chain covers ${t}`);
  return best;
}

async function show(state: State) {
  for (const team of TEAMS) {
    const at = await scorecardPda(address(state.period), address(await solana.teamEntrant(team)));
    const { value } = await rpc.getAccountInfo(at, { encoding: "base64" }).send();
    const card = value ? decodeScorecard(Buffer.from(value.data[0], "base64")) : null;
    console.log(
      team,
      card
        ? {
            hours: card.hours,
            calls: card.calls,
            brierSum: card.brierSum.toString(),
            monkeysWorse: card.monkeysWorse,
            missedHours: card.missedHours,
            missedCalls: card.missedCalls,
          }
        : "no scorecard yet",
    );
  }
}

const step = process.argv[2];
if (step === "open") {
  const now = systemClock.nowSec();
  const t = Math.floor(now / HOUR) * HOUR + HOUR;
  if (existsSync(STATE) && load().t >= t) throw new Error("a smoke hour is already open");
  await stepUniverse(ctx, t);
  const round = await repo.getArenaRound(t);
  if (round?.status !== "opened")
    throw new Error(`round not opened: ${round?.error ?? "no universe"}`);
  console.log(`round ${t}: ${round.roundSig}`);
  const period = await periodFor(t);
  const tokens = round.tokens as State["tokens"];
  const state: State = { t, period: period.address, tokens, entries: [] };
  for (const [i, team] of TEAMS.entries()) {
    await solana.ensureTeam(team);
    const entrant = address(await solana.teamEntrant(team));
    const ps = tokens.map((_, k) => ((k + i) % 2 === 0 ? 6000 : 4000));
    const saltHex = randomBytes(32).toString("hex");
    state.entries.push({ team, ps, saltHex });
    writeFileSync(STATE, JSON.stringify(state, null, 2)); // before the seal goes out
    const sig = await solana.sealEntry({
      team,
      t,
      commitmentHex: entryCommitment({ t, entrant, ps, saltHex }),
      period: { configHash: period.p!.configHash, startT: period.p!.startT },
    });
    console.log(`${team} sealed: ${sig}`);
  }
} else if (step === "settle") {
  const state = load();
  await repo.upsertArenaRound(state.t, {
    tokens: state.tokens,
    universeHash: universeHash(state.tokens),
    status: "opened",
  });
  await postArenaOutcomes(ctx, state.t);
  const round = await repo.getArenaRound(state.t);
  if (round?.status !== "posted") throw new Error("outcomes not posted yet (before T+65′?)");
  console.log(`outcomes ${state.t}: ${round.outcomesSig}`);
  const a = state.entries.find((e) => e.team === "smoke-a")!;
  console.log(
    `smoke-a revealed: ${await solana.revealEntry({ team: a.team, t: state.t, ps: a.ps, saltHex: a.saltHex })}`,
  );
  await show(state);
} else if (step === "forfeit") {
  const state = load();
  const b = state.entries.find((e) => e.team === "smoke-b")!;
  let refused = "";
  try {
    await solana.revealEntry({ team: b.team, t: state.t, ps: b.ps, saltHex: b.saltHex });
  } catch (error) {
    refused = describe(error);
  }
  if (!refused) throw new Error("smoke-b's late reveal was accepted: the window did not close");
  console.log(
    `late reveal refused: ${/RevealClosed|0x1778|6008/.test(refused) ? "RevealClosed" : refused}`,
  );
  for (const open of await solana.unrevealedSeals(state.t))
    console.log(`forfeit ${open.seal}: ${await solana.forfeit({ ...open, t: state.t })}`);
  await show(state);
} else if (step === "show") {
  await show(load());
} else {
  throw new Error("usage: arena-smoke open|settle|forfeit|show");
}
process.exit(0);
