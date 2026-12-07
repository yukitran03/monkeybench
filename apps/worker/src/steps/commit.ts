import { batchMemo, buildBatch, type CallRow, type UniverseEntry } from "@monkeybench/core";
import type { Ctx } from "../ctx";
import { sealArenaEntries } from "./arena";

const DEADLINE_BEFORE_T_SEC = 2 * 60;

/**
 * Seals the hour's batch hash in the seal program, under the batch's period, with the memo
 * `mb1:batch:<T>:<hash>` in the same transaction, before T−2′. Retries a failed send until then;
 * past it the hour is marked missed and nothing is sent. A batch that is not in `analyzed`
 * (already committed, missed or skipped) is left alone, so a second run sends nothing.
 */
export async function stepCommit(
  ctx: Ctx,
  T: number,
  options: { retryDelayMs?: number } = {},
): Promise<void> {
  const batch = await ctx.repo.getBatch(T);
  if (batch?.status !== "analyzed") return;
  const deadline = T - DEADLINE_BEFORE_T_SEC;
  if (ctx.clock.nowSec() >= deadline) {
    await ctx.repo.upsertBatch(T, {
      status: "missed",
      error: "commit: deadline passed before sending",
    });
    return;
  }
  if (batch.snapshotRoot == null || batch.configHash == null || batch.periodId == null) {
    await ctx.repo.upsertBatch(T, {
      status: "missed",
      error: "commit: batch is missing its roots or period",
    });
    return;
  }

  const period = await ctx.repo.getPeriod(batch.periodId);
  if (period?.startT == null) {
    await ctx.repo.upsertBatch(T, {
      status: "missed",
      error: `commit: period ${batch.periodId} has no first hour on chain`,
    });
    return;
  }

  const calls: CallRow[] = (await ctx.repo.callsFor(T)).map((c) => ({
    variant: c.variant,
    analyst: c.analyst as CallRow["analyst"],
    memory: c.memory,
    token: c.token,
    p: c.p,
    reason: c.reason,
  }));
  const built = buildBatch({
    t: T,
    universe: (batch.universe ?? []) as UniverseEntry[],
    snapshotRoot: batch.snapshotRoot,
    calls,
    lessonSetHashes: (batch.lessonSetHashes ?? {}) as Record<string, string>,
    configHash: batch.configHash,
    periodId: batch.periodId,
  });
  await ctx.repo.upsertBatch(T, {
    batchJson: built.json,
    batchHash: built.hash,
    callsRoot: built.callsRoot,
  });

  const arenaPeriod = { configHash: period.configHash, startT: period.startT };
  let lastError = "no attempt";
  while (ctx.clock.nowSec() < deadline) {
    try {
      const memoSig = await ctx.solana.seal({
        t: T,
        hashHex: built.hash,
        period: { configHash: period.configHash, startT: period.startT },
        memo: batchMemo(T, built.hash),
      });
      await ctx.repo.upsertBatch(T, { status: "committed", memoSig, committedAt: new Date() });
      lastError = "";
      break;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await new Promise((resolve) => setTimeout(resolve, options.retryDelayMs ?? 5_000));
    }
  }
  if (lastError !== "")
    await ctx.repo.upsertBatch(T, { status: "missed", error: `commit: ${lastError}` });
  // The arena does not depend on the house batch: its entries may still go out before T. It sits
  // outside the retry loop, so nothing it does can make the house seal be retried.
  await sealArenaEntries(ctx, T, arenaPeriod);
}
