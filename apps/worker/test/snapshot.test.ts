import { readFileSync } from "node:fs";
import { merkleRoot, snapshotLeaf, type UniverseEntry } from "@monkeybench/core";
import { createRepo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { describe, expect, it } from "vitest";
import { snapshotPaths, stepSnapshot } from "../src/steps/snapshot";
import { fakeCoinGecko, testCtx } from "./helpers";

const fixture = JSON.parse(
  readFileSync(
    new URL("../../../packages/core/test/fixtures/inputs-blip.json", import.meta.url),
    "utf8",
  ),
) as Record<string, unknown>;

const T = 1_796_623_200;

function entry(token: string): UniverseEntry {
  return {
    token,
    symbol: token.toUpperCase(),
    pool: `pool-${token}`,
    reserveUsd: 100_000,
    c: 0.009,
    rank: 1,
  };
}

/** Every analyst path for each token answers with the fixture's matching response. */
function routesFor(entries: UniverseEntry[]): Record<string, unknown> {
  const routes: Record<string, unknown> = {};
  for (const e of entries) {
    for (const s of snapshotPaths(e)) {
      const name = s.path.includes("/trades")
        ? "trades"
        : s.path.includes("/top_traders")
          ? "topTraders"
          : s.path.includes("/top_holders")
            ? "topHolders"
            : s.path.endsWith("/info")
              ? "info"
              : s.path.includes("/ohlcv/minute")
                ? "ohlcvMinute"
                : s.path.includes("/ohlcv/hour")
                  ? "ohlcvHour"
                  : "pool";
      routes[s.path] = fixture[name];
    }
  }
  return routes;
}

async function setup(entries: UniverseEntry[], failing = new Set<string>()) {
  const repo = createRepo(await createTestDb());
  await repo.upsertBatch(T, { status: "universe", universe: entries });
  const cg = fakeCoinGecko(routesFor(entries), failing);
  return { repo, ctx: testCtx({ repo, cg, nowSec: T - 14 * 60 }) };
}

describe("stepSnapshot", () => {
  it("drops a token whose input failed and seals the rest", async () => {
    const entries = ["a", "b", "c", "d"].map(entry);
    const failing = new Set([`/onchain/networks/solana/tokens/b/top_holders`]);
    const { repo, ctx } = await setup(entries, failing);
    await stepSnapshot(ctx, T);

    const batch = await repo.getBatch(T);
    expect(batch?.status).toBe("snapshot");
    expect((batch?.universe as UniverseEntry[]).map((e) => e.token)).toEqual(["a", "c", "d"]);

    const rows = (await repo.snapshotsFor(T)).filter((r) => r.token !== "b");
    const leaves = rows
      .sort((x, y) => (x.token + x.path < y.token + y.path ? -1 : 1))
      .map((r) => snapshotLeaf({ path: r.path, fetchedAt: r.fetchedAt, bodySha256: r.bodySha256 }));
    expect(batch?.snapshotRoot).toBe(merkleRoot(leaves));
    expect(rows).toHaveLength(3 * 7);
  });

  it("gives the same root for the same inputs", async () => {
    const entries = ["a", "c", "d"].map(entry);
    const first = await setup(entries);
    const second = await setup(entries);
    await stepSnapshot(first.ctx, T);
    await stepSnapshot(second.ctx, T);
    expect((await first.repo.getBatch(T))?.snapshotRoot).toBe(
      (await second.repo.getBatch(T))?.snapshotRoot,
    );
  });

  it("skips the hour when fewer than 3 tokens keep all their inputs", async () => {
    const entries = ["a", "b", "c"].map(entry);
    const { repo, ctx } = await setup(
      entries,
      new Set([`/onchain/networks/solana/pools/pool-a/trades`]),
    );
    await stepSnapshot(ctx, T);
    expect((await repo.getBatch(T))?.status).toBe("skipped");
  });
});
