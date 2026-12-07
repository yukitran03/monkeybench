import type { Repo } from "@monkeybench/db";
import type { CgResponse, CoinGecko } from "../src/coingecko";
import type { Ctx, Provider, Solana } from "../src/ctx";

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

const unusedSolana: Solana = {
  address: "test",
  memo: async () => {
    throw new Error("solana not set in this test");
  },
};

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
