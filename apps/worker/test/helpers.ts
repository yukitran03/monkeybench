import type { Repo } from "@monkeybench/db";
import type { CgResponse, CoinGecko } from "../src/coingecko";
import type { Ctx, OpenPeriodInput, PeriodRef, Provider, Solana } from "../src/ctx";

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
};

export interface FakeSolana extends Solana {
  /** Every memo text that went out, alone or with a program instruction. */
  memos: string[];
  seals: { t: number; hashHex: string; period: PeriodRef }[];
  settles: { t: number; hashHex: string }[];
  opened: OpenPeriodInput[];
  attempts: { seal: number; settle: number };
}

/**
 * Solana stand-in. `failSeals`/`failSettles` make the first N attempts throw; `periodExists`
 * makes openPeriod report an identical period already on chain. Signatures are `sig-<n>`.
 */
export function fakeSolana(
  opts: { failSeals?: number; failSettles?: number; periodExists?: boolean } = {},
): FakeSolana {
  const solana: FakeSolana = {
    address: "committer",
    memos: [],
    seals: [],
    settles: [],
    opened: [],
    attempts: { seal: 0, settle: 0 },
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
}): Ctx {
  const now = opts.nowSec;
  return {
    cfg: {
      COINGECKO_API_KEY: "test",
      DATABASE_URL: "test",
      SOLANA_RPC_URL: "https://api.devnet.solana.com",
      PORT: 0,
    },
    cg: opts.cg ?? fakeCoinGecko({}),
    repo: opts.repo,
    provider: opts.provider ?? unusedProvider,
    solana: opts.solana ?? unusedSolana,
    clock: { nowSec: typeof now === "function" ? now : () => now },
  };
}
