import { readFileSync } from "node:fs";
import { snapshotPaths } from "@monkeybench/core";
import { createRepo, type Repo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { describe, expect, it } from "vitest";
import { info, NOW, pool } from "../../../packages/core/test/fixtures/universe";
import type { Ctx, Solana } from "../src/ctx";
import { createTicker, defaultSteps, type Steps } from "../src/cycle";
import { fakeProvider } from "../src/llm";
import { fakeCoinGecko, fakeSolana, testCtx } from "./helpers";

const inputs = JSON.parse(
  readFileSync(
    new URL("../../../packages/core/test/fixtures/inputs-blip.json", import.meta.url),
    "utf8",
  ),
) as Record<string, unknown>;

const T = NOW + 3600; // the window under test starts one hour after the fixtures' "now"
const tokens = ["t1", "t2", "t3"];

function fixtureName(path: string): string {
  if (path.includes("/trades")) return "trades";
  if (path.includes("/top_traders")) return "topTraders";
  if (path.includes("/top_holders")) return "topHolders";
  if (path.endsWith("/info")) return "info";
  if (path.includes("/ohlcv/minute")) return "ohlcvMinute";
  if (path.includes("/ohlcv/hour")) return "ohlcvHour";
  return "pool";
}

function world(): Record<string, unknown> {
  const routes: Record<string, unknown> = {
    "/onchain/networks/solana/trending_pools?page=1": { data: tokens.map((t) => pool(t, {})) },
  };
  for (const token of tokens) {
    for (const s of snapshotPaths({ token, pool: `pool-${token}` }))
      routes[s.path] = inputs[fixtureName(s.path)];
    routes[`/onchain/networks/solana/tokens/${token}/info`] = info(token);
  }
  return routes;
}

const countingSolana = () => fakeSolana();

/** Settle and lessons stand-ins: they only move the status (Task 11 does the real work). */
const statusOnly: Pick<Steps, "settle" | "lessons"> = {
  settle: async (ctx, t) => {
    await ctx.repo.upsertBatch(t, { status: "settled" });
  },
  lessons: async (ctx, t) => {
    await ctx.repo.upsertBatch(t, { status: "lessoned" });
  },
};

function ctxAt(repo: Repo, solana: Solana, clock: () => number): Ctx {
  return testCtx({
    repo,
    cg: fakeCoinGecko(world()),
    provider: fakeProvider(),
    solana,
    nowSec: clock,
  });
}

describe("tick", () => {
  it("takes an hour from universe to lessons with exactly one memo", async () => {
    const repo = createRepo(await createTestDb());
    const solana = countingSolana();
    let now = T - 16 * 60;
    const tick = createTicker(
      ctxAt(repo, solana, () => now),
      { ...defaultSteps, ...statusOnly },
    );
    for (; now <= T + 70 * 60; now += 30) await tick();

    // The next hour starts at T+45′ and commits its own memo; this hour has exactly one.
    expect(solana.memos.filter((m) => m.startsWith(`mb1:batch:${T}:`))).toHaveLength(1);
    const batch = await repo.getBatch(T);
    expect(batch?.status).toBe("lessoned");
    expect(batch?.periodId).toBe((await repo.currentPeriod())?.id);
    expect(batch?.configHash).toMatch(/^[0-9a-f]{64}$/);
  }, 60_000); // 173 ticks through an in-memory Postgres

  it("commits once after a restart at T−3′ that finds the batch analyzed", async () => {
    const repo = createRepo(await createTestDb());
    const solana = countingSolana();
    let now = T - 12 * 60;
    const noCommit: Steps = { ...defaultSteps, ...statusOnly, commit: async () => {} };
    await createTicker(
      ctxAt(repo, solana, () => now),
      noCommit,
    )();
    expect((await repo.getBatch(T))?.status).toBe("analyzed");

    now = T - 3 * 60;
    const restarted = createTicker(
      ctxAt(repo, solana, () => now),
      { ...defaultSteps, ...statusOnly },
    );
    await restarted();
    await restarted();
    expect(solana.memos).toHaveLength(1);
    expect((await repo.getBatch(T))?.status).toBe("committed");
  });

  it("marks an analyzed batch missed after a restart at T+1′, without a memo", async () => {
    const repo = createRepo(await createTestDb());
    const solana = countingSolana();
    let now = T - 12 * 60;
    await createTicker(
      ctxAt(repo, solana, () => now),
      { ...defaultSteps, ...statusOnly, commit: async () => {} },
    )();

    now = T + 60;
    await createTicker(
      ctxAt(repo, solana, () => now),
      { ...defaultSteps, ...statusOnly },
    )();
    expect(solana.memos).toHaveLength(0);
    expect((await repo.getBatch(T))?.status).toBe("missed");
  });

  it("never sends two memos from overlapping ticks", async () => {
    const repo = createRepo(await createTestDb());
    const solana = countingSolana();
    const tick = createTicker(
      ctxAt(repo, solana, () => T - 12 * 60),
      { ...defaultSteps, ...statusOnly },
    );
    await Promise.all([tick(), tick(), tick()]);
    expect(solana.memos).toHaveLength(1);
  });
});

describe("defaultSteps", () => {
  it("wires the real settle and lessons steps", async () => {
    const { stepSettle } = await import("../src/steps/settle");
    const { stepLessons } = await import("../src/steps/lessons");
    expect(defaultSteps.settle).toBe(stepSettle);
    expect(defaultSteps.lessons).toBe(stepLessons);
  });
});

describe("official periods", () => {
  it("refuse to run on the fake provider", async () => {
    const repo = createRepo(await createTestDb());
    const { configHash } = await import("@monkeybench/core");
    const { frozenConfig } = await import("../src/frozen-config");
    await repo.createPeriod({ configHash: configHash(frozenConfig()), official: true, startT: T });
    const tick = createTicker(
      ctxAt(repo, countingSolana(), () => T - 12 * 60),
      { ...defaultSteps, ...statusOnly },
    );
    await expect(tick()).rejects.toThrow(/fake provider/);
    expect(await repo.getBatch(T)).toBeUndefined();
  });
});

describe("periods on chain", () => {
  const hashNow = async () => {
    const { configHash } = await import("@monkeybench/core");
    const { frozenConfig } = await import("../src/frozen-config");
    return configHash(frozenConfig());
  };

  it("opens a shakedown period on chain from the next hour, then records it", async () => {
    const repo = createRepo(await createTestDb());
    const solana = fakeSolana();
    const tick = createTicker(
      ctxAt(repo, solana, () => T - 12 * 60),
      {
        ...defaultSteps,
        ...statusOnly,
      },
    );
    await tick();
    expect(solana.opened).toEqual([
      { configHash: await hashNow(), preregHash: null, startT: T, official: false, memo: null },
    ]);
    expect(await repo.currentPeriod()).toMatchObject({ official: false, startT: T });
  });

  it("replaces a period that has no first hour on chain with one that has", async () => {
    const repo = createRepo(await createTestDb());
    await repo.createPeriod({ configHash: await hashNow(), official: false });
    const solana = fakeSolana();
    const tick = createTicker(
      ctxAt(repo, solana, () => T - 12 * 60),
      {
        ...defaultSteps,
        ...statusOnly,
      },
    );
    await tick();
    expect(solana.opened).toHaveLength(1);
    expect((await repo.currentPeriod())?.startT).toBe(T);
  });

  it("records the period once when the chain already has it", async () => {
    const repo = createRepo(await createTestDb());
    const solana = fakeSolana({ periodExists: true });
    const tick = createTicker(
      ctxAt(repo, solana, () => T - 12 * 60),
      {
        ...defaultSteps,
        ...statusOnly,
      },
    );
    await tick();
    const first = await repo.currentPeriod();
    await tick();
    expect(first?.startT).toBe(T);
    expect((await repo.currentPeriod())?.id).toBe(first?.id);
    expect(solana.opened).toHaveLength(1);
  });

  it("seals an hour before the official start under the previous period", async () => {
    const repo = createRepo(await createTestDb());
    const hash = await hashNow();
    const shakedown = await repo.createPeriod({
      configHash: hash,
      official: false,
      startT: T - 7200,
    });
    await repo.createPeriod({ configHash: hash, official: true, startT: T + 3600 });
    const solana = fakeSolana();
    const ctx = testCtx({
      repo,
      cg: fakeCoinGecko(world()),
      provider: { ...fakeProvider(), name: "anthropic" },
      solana,
      nowSec: T - 12 * 60,
    });
    await createTicker(ctx, { ...defaultSteps, ...statusOnly })();
    expect((await repo.getBatch(T))?.periodId).toBe(shakedown.id);
    expect(solana.seals[0]?.period).toEqual({ configHash: hash, startT: T - 7200 });
  });
});
