import { createRepo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { describe, expect, it } from "vitest";
import { info, NOW, pool } from "../../../packages/core/test/fixtures/universe";
import { stepUniverse } from "../src/steps/universe";
import { fakeCoinGecko, fakeSolana, testCtx } from "./helpers";

const T = Math.ceil(NOW / 3600) * 3600;

function routes(names: string[]): Record<string, unknown> {
  return {
    "/onchain/networks/solana/trending_pools?page=1": { data: names.map((n) => pool(n, {})) },
    ...Object.fromEntries(names.map((n) => [`/onchain/networks/solana/tokens/${n}/info`, info(n)])),
  };
}

describe("stepUniverse", () => {
  it("stores the universe and moves the batch to universe", async () => {
    const repo = createRepo(await createTestDb());
    const cg = fakeCoinGecko(routes(["a1", "a2", "a3", "a4"]));
    await stepUniverse(testCtx({ repo, cg, nowSec: NOW }), T);
    const batch = await repo.getBatch(T);
    expect(batch?.status).toBe("universe");
    expect((batch?.universe as { token: string }[]).map((e) => e.token)).toEqual([
      "a1",
      "a2",
      "a3",
      "a4",
    ]);
  });

  it("opens the hour's arena round from the universe, in order", async () => {
    const repo = createRepo(await createTestDb());
    const solana = fakeSolana();
    const cg = fakeCoinGecko(routes(["a1", "a2", "a3"]));
    await stepUniverse(testCtx({ repo, cg, solana, nowSec: NOW }), T);
    expect(solana.rounds.map((r) => [r.t, r.tokens])).toEqual([[T, ["a1", "a2", "a3"]]]);
    expect((await repo.getArenaRound(T))?.status).toBe("opened");
  });

  it("reuses token info fetched in the last 24 hours", async () => {
    const repo = createRepo(await createTestDb());
    const cg = fakeCoinGecko(routes(["b1", "b2", "b3"]));
    await stepUniverse(testCtx({ repo, cg, nowSec: NOW }), T);
    await stepUniverse(testCtx({ repo, cg, nowSec: NOW + 3600 }), T + 3600);
    expect(cg.calls.filter((p) => p.endsWith("/info"))).toHaveLength(3);
  });

  it("skips the hour when fewer than 3 tokens pass", async () => {
    const repo = createRepo(await createTestDb());
    await stepUniverse(testCtx({ repo, cg: fakeCoinGecko(routes(["c1", "c2"])), nowSec: NOW }), T);
    expect((await repo.getBatch(T))?.status).toBe("skipped");
  });
});
