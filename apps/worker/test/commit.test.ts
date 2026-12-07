import { createRepo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { describe, expect, it } from "vitest";
import type { Solana } from "../src/ctx";
import { stepCommit } from "../src/steps/commit";
import { testCtx } from "./helpers";

const T = 1_796_623_200;
const universe = [
  { token: "tokA", symbol: "AAA", pool: "poolA", reserveUsd: 100000, c: 0.009, rank: 1 },
  { token: "tokB", symbol: "BBB", pool: "poolB", reserveUsd: 90000, c: 0.01, rank: 2 },
];

/** Solana stand-in: throws for the first `failures` memos, then returns a signature. */
function fakeSolana(failures = 0): Solana & { memos: string[] } {
  let attempts = 0;
  const solana = {
    address: "committer",
    memos: [] as string[],
    async memo(text: string): Promise<string> {
      attempts++;
      if (attempts <= failures) throw new Error("blockhash expired");
      solana.memos.push(text);
      return `sig-${solana.memos.length}`;
    },
  };
  return solana;
}

async function analyzedBatch() {
  const repo = createRepo(await createTestDb());
  await repo.upsertBatch(T, { status: "universe" });
  await repo.upsertBatch(T, { status: "snapshot" });
  await repo.upsertBatch(T, {
    status: "analyzed",
    universe,
    snapshotRoot: "ab".repeat(32),
    lessonSetHashes: { flow: "cd".repeat(32) },
    configHash: "ef".repeat(32),
    periodId: 1,
  });
  await repo.insertCalls(
    universe.map((u, i) => ({
      t: T,
      variant: "flow+mem",
      analyst: "flow",
      memory: true,
      token: u.token,
      p: 0.3 + i / 10,
      reason: "r",
    })),
  );
  return repo;
}

describe("stepCommit", () => {
  it("retries a failed send and commits before the deadline", async () => {
    const repo = await analyzedBatch();
    const solana = fakeSolana(2);
    await stepCommit(testCtx({ repo, solana, nowSec: T - 5 * 60 }), T, { retryDelayMs: 0 });

    const batch = await repo.getBatch(T);
    expect(batch?.status).toBe("committed");
    expect(batch?.memoSig).toBe("sig-1");
    expect(solana.memos).toEqual([`mb1:batch:${T}:${batch?.batchHash}`]);
    expect(JSON.parse(batch!.batchJson!).callCount).toBe(2);
  });

  it("never sends after T−2′ and marks the hour missed", async () => {
    const repo = await analyzedBatch();
    const solana = fakeSolana();
    await stepCommit(testCtx({ repo, solana, nowSec: T - 60 }), T, { retryDelayMs: 0 });
    expect(solana.memos).toEqual([]);
    expect((await repo.getBatch(T))?.status).toBe("missed");
  });

  it("sends nothing for a batch that is already committed", async () => {
    const repo = await analyzedBatch();
    const solana = fakeSolana();
    const ctx = testCtx({ repo, solana, nowSec: T - 5 * 60 });
    await stepCommit(ctx, T, { retryDelayMs: 0 });
    await stepCommit(ctx, T, { retryDelayMs: 0 });
    expect(solana.memos).toHaveLength(1);
  });

  it("marks the hour missed when every send fails until the deadline", async () => {
    const repo = await analyzedBatch();
    let now = T - 5 * 60;
    const solana = fakeSolana(1000);
    await stepCommit(testCtx({ repo, solana, nowSec: () => (now += 30) }), T, { retryDelayMs: 0 });
    expect((await repo.getBatch(T))?.status).toBe("missed");
  });
});
