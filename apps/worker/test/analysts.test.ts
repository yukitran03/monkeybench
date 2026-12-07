import { readFileSync } from "node:fs";
import { merkleRoot, sha256Hex, type UniverseEntry } from "@monkeybench/core";
import { createRepo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { describe, expect, it } from "vitest";
import type { Provider } from "../src/ctx";
import { fakeProvider } from "../src/llm";
import { stepAnalysts } from "../src/steps/analysts";
import { snapshotPaths, stepSnapshot } from "../src/steps/snapshot";
import { fakeCoinGecko, testCtx } from "./helpers";

const fixture = JSON.parse(
  readFileSync(
    new URL("../../../packages/core/test/fixtures/inputs-blip.json", import.meta.url),
    "utf8",
  ),
) as Record<string, unknown>;
const T = 1_796_623_200;
const entries: UniverseEntry[] = ["a", "b", "c"].map((token) => ({
  token,
  symbol: token.toUpperCase(),
  pool: `pool-${token}`,
  reserveUsd: 100_000,
  c: 0.009,
  rank: 1,
}));

function fixtureName(path: string): string {
  if (path.includes("/trades")) return "trades";
  if (path.includes("/top_traders")) return "topTraders";
  if (path.includes("/top_holders")) return "topHolders";
  if (path.endsWith("/info")) return "info";
  if (path.includes("/ohlcv/minute")) return "ohlcvMinute";
  if (path.includes("/ohlcv/hour")) return "ohlcvHour";
  return "pool";
}

/** A batch at `snapshot` with real-shaped inputs for three tokens. */
async function snapshotted(provider: Provider, nowSec: () => number) {
  const repo = createRepo(await createTestDb());
  await repo.upsertBatch(T, { status: "universe", universe: entries });
  const routes = Object.fromEntries(
    entries.flatMap((e) => snapshotPaths(e).map((s) => [s.path, fixture[fixtureName(s.path)]])),
  );
  const ctx = testCtx({ repo, cg: fakeCoinGecko(routes), provider, nowSec });
  await stepSnapshot(ctx, T);
  return { repo, ctx };
}

describe("stepAnalysts", () => {
  it("stores six variants' calls and the lesson set hashes", async () => {
    const { repo, ctx } = await snapshotted(fakeProvider(), () => T - 12 * 60);
    await repo.insertLesson({
      analyst: "flow",
      createdAt: new Date((T - 3600) * 1000),
      text: "spikes fade",
      hash: sha256Hex("spikes fade"),
      sourceT: T - 7200,
    });
    await stepAnalysts(ctx, T, { retryDelayMs: 0 });

    const batch = await repo.getBatch(T);
    expect(batch?.status).toBe("analyzed");
    expect(await repo.callsFor(T)).toHaveLength(6 * 3);
    expect(batch?.lessonSetHashes).toEqual({
      flow: merkleRoot([sha256Hex("spikes fade")]),
      safety: sha256Hex(""),
      momentum: sha256Hex(""),
    });
  });

  it("marks one variant missed after the deadline and keeps the other five", async () => {
    let now = T - 12 * 60;
    const clock = () => (now += 20);
    const failsWithLessons: Provider = {
      name: "fake",
      async callJson(system, user, schema) {
        if (user.includes("spikes fade")) throw new Error("model unavailable");
        return fakeProvider().callJson(system, user, schema);
      },
    };
    const { repo, ctx } = await snapshotted(failsWithLessons, clock);
    await repo.insertLesson({
      analyst: "flow",
      createdAt: new Date((T - 3600) * 1000),
      text: "spikes fade",
      hash: sha256Hex("spikes fade"),
      sourceT: T - 7200,
    });
    await stepAnalysts(ctx, T, { retryDelayMs: 0 });

    const calls = await repo.callsFor(T);
    expect(new Set(calls.map((c) => c.variant))).toEqual(
      new Set(["flow-mem", "safety+mem", "safety-mem", "momentum+mem", "momentum-mem"]),
    );
    const batch = await repo.getBatch(T);
    expect(batch?.status).toBe("analyzed");
    expect(batch?.error).toContain("flow+mem");
  });
});
