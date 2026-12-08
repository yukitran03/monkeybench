import { createHash } from "node:crypto";
import type { Repo } from "@monkeybench/db";
import { getBase58Decoder } from "@solana/kit";
import type { CgResponse, CoinGecko } from "../src/coingecko";
import type { Ctx, OpenPeriodInput, PayFn, PeriodRef, Provider, Solana } from "../src/ctx";

/** CoinGecko stand-in: answers from a path → JSON map, 404 otherwise, and records every path. */
export function fakeCoinGecko(routes: Record<string, unknown>, failing: Set<string> = new Set()) {
  const calls: string[] = [];
  const cg: CoinGecko & { calls: string[] } = {
    calls,
    async get(path: string): Promise<CgResponse> {
      calls.push(path);
      if (failing.has(path))
        return { path, status: 503, body: "unavailable", json: null, fetchedAt: 0 };
      const json = routes[path];
      const body = json === undefined ? '{"status":{"error_code":404}}' : JSON.stringify(json);
      return {
        path,
        status: json === undefined ? 404 : 200,
        body,
        json: json ?? null,
        fetchedAt: 0,
      };
    },
  };
  return cg;
}

const unusedProvider: Provider = {
  name: "fake",
  callJson: async () => {
    throw new Error("provider not set in this test");
  },
};

const unused = async (): Promise<never> => {
  throw new Error("solana not set in this test");
};
const unusedSolana: Solana = {
  address: "test",
  memo: unused,
  seal: unused,
  settle: unused,
  openPeriod: unused,
  ensureHouse: unused,
  openRound: unused,
  roundUniverseHash: unused,
  teamCard: unused,
  sealOf: unused,
  postOutcomes: unused,
  ensureTeam: unused,
  teamEntrant: unused,
  sealEntry: unused,
  revealEntry: unused,
  unrevealedSeals: unused,
  forfeit: unused,
};

/** A valid, made-up address for a name: base58 of sha256(name). */
export function fakeAddress(name: string): string {
  return getBase58Decoder().decode(createHash("sha256").update(name).digest());
}

export interface FakeSolana extends Solana {
  /** Every memo text that went out, alone or with a program instruction. */
  memos: string[];
  seals: { t: number; hashHex: string; period: PeriodRef }[];
  settles: { t: number; hashHex: string }[];
  opened: OpenPeriodInput[];
  attempts: { seal: number; settle: number };
  rounds: Parameters<Solana["openRound"]>[0][];
  outcomesPosted: Parameters<Solana["postOutcomes"]>[0][];
  teams: string[];
  entrySeals: Parameters<Solana["sealEntry"]>[0][];
  reveals: Parameters<Solana["revealEntry"]>[0][];
  forfeits: Parameters<Solana["forfeit"]>[0][];
  /** What unrevealedSeals(t) returns, by hour. */
  unrevealed: Map<number, Awaited<ReturnType<Solana["unrevealedSeals"]>>>;
}

/**
 * Solana stand-in. `failSeals`/`failSettles` make the first N attempts throw; `periodExists`
 * makes openPeriod report an identical period already on chain. Signatures are `sig-<n>`.
 */
export function fakeSolana(
  opts: {
    failSeals?: number;
    failSettles?: number;
    periodExists?: boolean;
    failOpenRound?: boolean;
    /** The universe hash a Round account on chain holds for every hour; none when unset. */
    chainRoundHash?: string;
    /** Each team's scorecard as teamCard returns it; none when unset. */
    cards?: Record<string, { hours: number; missedHours: number; percentile: number | null }>;
    /** Seals on chain by "team:t": the commitment, entrant and period sealOf returns. */
    chainSeals?: Record<string, { commitmentHex: string; entrant: string; period: string }>;
    /** Runs before each entry seal is recorded, e.g. to check what the DB holds then. */
    beforeSealEntry?: (input: Parameters<Solana["sealEntry"]>[0]) => Promise<void>;
  } = {},
): FakeSolana {
  const solana: FakeSolana = {
    address: "committer",
    memos: [],
    seals: [],
    settles: [],
    opened: [],
    attempts: { seal: 0, settle: 0 },
    rounds: [],
    outcomesPosted: [],
    teams: [],
    entrySeals: [],
    reveals: [],
    forfeits: [],
    unrevealed: new Map(),
    async memo(text) {
      solana.memos.push(text);
      return `sig-${solana.memos.length}`;
    },
    async seal(input) {
      if (++solana.attempts.seal <= (opts.failSeals ?? 0)) throw new Error("blockhash expired");
      solana.seals.push({ t: input.t, hashHex: input.hashHex, period: input.period });
      return solana.memo(input.memo);
    },
    async settle(input) {
      if (++solana.attempts.settle <= (opts.failSettles ?? 0)) throw new Error("rpc down");
      solana.settles.push({ t: input.t, hashHex: input.hashHex });
      return solana.memo(input.memo);
    },
    async openPeriod(input) {
      solana.opened.push(input);
      if (opts.periodExists) return "sig-existing";
      return input.memo === null ? "sig-open" : solana.memo(input.memo);
    },
    async ensureHouse() {},
    async openRound(input) {
      if (opts.failOpenRound) throw new Error("program has no open_round");
      solana.rounds.push(input);
      return `sig-round-${input.t}`;
    },
    async teamCard(team) {
      return opts.cards?.[team] ?? null;
    },
    async sealOf(team, t) {
      return opts.chainSeals?.[`${team}:${t}`] ?? null;
    },
    async roundUniverseHash() {
      return opts.chainRoundHash ?? null;
    },
    async postOutcomes(input) {
      solana.outcomesPosted.push(input);
      return `sig-outcomes-${input.t}`;
    },
    async ensureTeam(team) {
      if (!solana.teams.includes(team)) solana.teams.push(team);
      return fakeAddress(`wallet-${team}`);
    },
    async teamEntrant(team) {
      return fakeAddress(`entrant-${team}`);
    },
    async sealEntry(input) {
      await opts.beforeSealEntry?.(input);
      solana.entrySeals.push(input);
      return `sig-seal-${input.team}-${input.t}`;
    },
    async revealEntry(input) {
      solana.reveals.push(input);
      return `sig-reveal-${input.team}-${input.t}`;
    },
    async unrevealedSeals(t) {
      return solana.unrevealed.get(t) ?? [];
    },
    async forfeit(input) {
      solana.forfeits.push(input);
      return `sig-forfeit-${input.seal}`;
    },
  };
  return solana;
}

/** A Ctx for tests: a fixed clock and stand-ins for anything the test doesn't set. */
export function testCtx(opts: {
  repo: Repo;
  cg?: CoinGecko;
  provider?: Provider;
  solana?: Solana;
  nowSec: number | (() => number);
  pay?: PayFn;
}): Ctx {
  const now = opts.nowSec;
  return {
    cfg: {
      COINGECKO_API_KEY: "test",
      DATABASE_URL: "test",
      SOLANA_RPC_URL: "https://api.devnet.solana.com",
      PORT: 0,
      X402_SELLER_URL: "https://seller.test",
    },
    cg: opts.cg ?? fakeCoinGecko({}),
    repo: opts.repo,
    provider: opts.provider ?? unusedProvider,
    solana: opts.solana ?? unusedSolana,
    clock: { nowSec: typeof now === "function" ? now : () => now },
    pay: opts.pay ?? null,
  };
}
