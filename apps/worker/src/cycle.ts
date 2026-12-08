import { configHash } from "@monkeybench/core";
import type { Period } from "@monkeybench/db";
import type { Ctx } from "./ctx";
import { frozenConfig } from "./frozen-config";
import { forfeitDue, postArenaOutcomes, revealArenaEntries } from "./steps/arena";
import { stepAnalysts } from "./steps/analysts";
import { buyArenaCalls } from "./steps/buyers";
import { stepCommit } from "./steps/commit";
import { stepLessons } from "./steps/lessons";
import { stepSettle } from "./steps/settle";
import { stepSnapshot } from "./steps/snapshot";
import { stepUniverse } from "./steps/universe";

type Step = (ctx: Ctx, T: number) => Promise<void>;

/** The work done for an hour, one function per batch status. */
export interface Steps {
  universe: Step;
  snapshot: Step;
  analysts: Step;
  commit: Step;
  settle: Step;
  lessons: Step;
}

export const defaultSteps: Steps = {
  universe: stepUniverse,
  snapshot: stepSnapshot,
  analysts: (ctx, T) => stepAnalysts(ctx, T),
  commit: (ctx, T) => stepCommit(ctx, T),
  settle: stepSettle,
  lessons: stepLessons,
};

const HOUR = 3600;
const START_BEFORE_T_SEC = 15 * 60;
const COMMIT_DEADLINE_BEFORE_T_SEC = 2 * 60;
const SETTLE_AFTER_T_SEC = 65 * 60;
const KEEP_BODIES_SEC = 48 * HOUR;
const OPEN = ["pending", "universe", "snapshot", "analyzed"] as const;

/** The period for the current frozen config; a new shakedown period starts when the config changes. */
/**
 * The period for the current config. A new config opens a shakedown period on chain from the next
 * hour first, then records it; an identical period already on chain (say, after a crash between
 * the two) is fine.
 */
async function ensurePeriod(ctx: Ctx, now: number): Promise<Period> {
  const hash = configHash(frozenConfig());
  const current = await ctx.repo.currentPeriod();
  if (current !== undefined && current.configHash === hash && current.startT != null)
    return current;
  const startT = Math.floor(now / HOUR) * HOUR + HOUR;
  await ctx.solana.openPeriod({
    configHash: hash,
    preregHash: null,
    startT,
    official: false,
    memo: null,
  });
  return ctx.repo.createPeriod({ configHash: hash, official: false, startT });
}

/**
 * Moves one hour's batch through its pre-commit steps as far as it can go now. Past T−2′ an
 * unfinished batch is marked missed instead; it never commits late.
 */
async function advance(ctx: Ctx, steps: Steps, T: number, period: Period): Promise<void> {
  for (;;) {
    const batch = await ctx.repo.getBatch(T);
    const status = batch?.status;
    if (status !== undefined && !(OPEN as readonly string[]).includes(status)) return;
    if (ctx.clock.nowSec() >= T - COMMIT_DEADLINE_BEFORE_T_SEC && status !== "analyzed") {
      if (status !== undefined)
        await ctx.repo.upsertBatch(T, { status: "missed", error: "deadline passed mid-cycle" });
      return;
    }
    if (status === undefined) {
      // An hour before a new period's first hour stays with the period before it.
      const owner = (await ctx.repo.periodForHour(T)) ?? period;
      await ctx.repo.upsertBatch(T, {
        status: "pending",
        periodId: owner.id,
        configHash: owner.configHash,
      });
    } else if (status === "pending") await steps.universe(ctx, T);
    else if (status === "universe") await steps.snapshot(ctx, T);
    else if (status === "snapshot") await steps.analysts(ctx, T);
    else if (status === "analyzed") await steps.commit(ctx, T);
    if ((await ctx.repo.getBatch(T))?.status === status) return;
  }
}

async function runTick(ctx: Ctx, steps: Steps): Promise<void> {
  const now = ctx.clock.nowSec();
  const period = await ensurePeriod(ctx, now);
  if (period.official && ctx.provider.name === "fake") {
    throw new Error("an official period cannot run on the fake provider; set ANTHROPIC_API_KEY");
  }
  const nextT = Math.floor(now / HOUR) * HOUR + HOUR;

  for (const batch of await ctx.repo.batchesWithStatus(OPEN)) {
    if (batch.t !== nextT) await advance(ctx, steps, batch.t, period);
  }
  if (now >= nextT - START_BEFORE_T_SEC) await advance(ctx, steps, nextT, period);

  for (const batch of await ctx.repo.batchesWithStatus(["committed"])) {
    if (now >= batch.t + SETTLE_AFTER_T_SEC) {
      await steps.settle(ctx, batch.t);
      await ctx.repo.pruneSnapshotBodies(now - KEEP_BODIES_SEC);
    }
  }
  for (const batch of await ctx.repo.batchesWithStatus(["settled"]))
    await steps.lessons(ctx, batch.t);

  await runArena(ctx, now);

  await ctx.repo.beat(`tick at ${now}`);
}

/** The arena's after-the-hour work. One failing round never stops the others or the tick. */
const FAILED_ROUND_RECHECK_SEC = 6 * 3600;

async function runArena(ctx: Ctx, now: number): Promise<void> {
  const attempt = async (what: string, work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      console.error(`${what}: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  // A failed round is rechecked on chain for a few hours, in case its open_round landed late.
  for (const round of await ctx.repo.arenaRoundsWithStatus(["opened", "failed"]))
    if (
      now >= round.t + SETTLE_AFTER_T_SEC &&
      (round.status === "opened" || now <= round.t + FAILED_ROUND_RECHECK_SEC)
    )
      await attempt(`outcomes ${round.t}`, () => postArenaOutcomes(ctx, round.t));
  for (const round of await ctx.repo.arenaRoundsWithStatus(["posted"]))
    await attempt(`reveals ${round.t}`, () => revealArenaEntries(ctx, round.t));
  await attempt("forfeits", () => forfeitDue(ctx, now));
  // The buyers shop for the hour that has just started, once its seals are closed.
  const hour = Math.floor(now / 3600) * 3600;
  await attempt(`buyers ${hour}`, () => buyArenaCalls(ctx, hour));
}

/**
 * Returns the worker's tick. Overlapping calls share the tick already running, so a batch is
 * never worked on twice at once.
 */
export function createTicker(ctx: Ctx, steps: Steps = defaultSteps): () => Promise<void> {
  let running: Promise<void> | undefined;
  return () => {
    running ??= runTick(ctx, steps).finally(() => {
      running = undefined;
    });
    return running;
  };
}
