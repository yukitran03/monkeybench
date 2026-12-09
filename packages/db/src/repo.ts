import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  like,
  lt,
  lte,
  ne,
  not,
  or,
  sql,
} from "drizzle-orm";
import type { Db } from "./client";
import {
  arenaEntries,
  arenaRounds,
  batches,
  buyerDecisions,
  calls,
  heartbeat,
  lessons,
  outcomes,
  periods,
  snapshots,
} from "./schema";

/** Batch lifecycle. Every state before `committed` may end in `missed` or `skipped`. */
export const BATCH_STATUSES = [
  "pending",
  "universe",
  "snapshot",
  "analyzed",
  "committed",
  "missed",
  "skipped",
  "settled",
  "lessoned",
] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

const NEXT: Record<BatchStatus, readonly BatchStatus[]> = {
  pending: ["universe", "missed", "skipped"],
  universe: ["snapshot", "missed", "skipped"],
  snapshot: ["analyzed", "missed", "skipped"],
  analyzed: ["committed", "missed"],
  committed: ["settled"],
  settled: ["lessoned"],
  missed: [],
  skipped: [],
  lessoned: [],
};

/** Statuses a batch may be in right before it moves to `status` (including `status` itself). */
function predecessors(status: BatchStatus): BatchStatus[] {
  return [status, ...BATCH_STATUSES.filter((from) => NEXT[from].includes(status))];
}

export type Batch = typeof batches.$inferSelect;
export type Period = typeof periods.$inferSelect;
export type PeriodInsert = Omit<typeof periods.$inferInsert, "id" | "createdAt">;
export type BatchPatch = Partial<Omit<typeof batches.$inferInsert, "t" | "status">> & {
  status?: BatchStatus;
};
export type SnapshotRow = typeof snapshots.$inferInsert;
export type Snapshot = typeof snapshots.$inferSelect;
export type CallInsert = typeof calls.$inferInsert;
export type Call = typeof calls.$inferSelect;
export type OutcomeInsert = typeof outcomes.$inferInsert;
export type Outcome = typeof outcomes.$inferSelect;
export type Lesson = typeof lessons.$inferSelect;
export type LessonInsert = Omit<typeof lessons.$inferInsert, "id">;

export type ArenaRoundStatus = "opened" | "failed" | "posted" | "closed";
export type ArenaRound = typeof arenaRounds.$inferSelect;
export type ArenaRoundPatch = Partial<Omit<typeof arenaRounds.$inferInsert, "t" | "status">> & {
  status?: ArenaRoundStatus;
};
export type ArenaEntryStatus = "pending" | "sealed" | "revealed" | "failed";
export type ArenaEntry = typeof arenaEntries.$inferSelect;
export type BuyerDecision = typeof buyerDecisions.$inferSelect;
export type BuyerDecisionInsert = Omit<
  typeof buyerDecisions.$inferInsert,
  "decision" | "createdAt"
> & {
  decision: "paid" | "refused" | "failed";
};
export type ArenaEntryInsert = Omit<typeof arenaEntries.$inferInsert, "status"> & {
  status: ArenaEntryStatus;
};
export type ArenaEntryPatch = Partial<
  Omit<typeof arenaEntries.$inferInsert, "t" | "team" | "status">
> & {
  status?: ArenaEntryStatus;
};

/** Data access for the worker. Status changes are compare-and-set, so concurrent ticks are safe. */
export function createRepo(db: Db) {
  return {
    async getBatch(t: number): Promise<Batch | undefined> {
      const [row] = await db.select().from(batches).where(eq(batches.t, t));
      return row;
    },

    /**
     * Creates the batch as `pending` if needed, then applies the patch. A status change only
     * succeeds from an allowed predecessor.
     * @throws "invalid status transition" when the batch is in a state that may not move there.
     */
    async upsertBatch(t: number, patch: BatchPatch): Promise<Batch> {
      await db.insert(batches).values({ t, status: "pending" }).onConflictDoNothing();
      const where =
        patch.status === undefined
          ? eq(batches.t, t)
          : and(eq(batches.t, t), inArray(batches.status, predecessors(patch.status)));
      const [row] = await db
        .update(batches)
        .set({ ...patch, updatedAt: new Date() })
        .where(where)
        .returning();
      if (row === undefined)
        throw new Error(`invalid status transition for batch ${t} to ${patch.status}`);
      return row;
    },

    async getPeriod(id: number): Promise<Period | undefined> {
      const [row] = await db.select().from(periods).where(eq(periods.id, id));
      return row;
    },

    /** The period an hour belongs to: the newest whose first hour is unknown or at most `t`. */
    async periodForHour(t: number): Promise<Period | undefined> {
      const [row] = await db
        .select()
        .from(periods)
        .where(or(isNull(periods.startT), lte(periods.startT, t)))
        .orderBy(desc(periods.id))
        .limit(1);
      return row;
    },

    /** The newest scoring period, if any. */
    async currentPeriod(): Promise<Period | undefined> {
      const [row] = await db.select().from(periods).orderBy(desc(periods.id)).limit(1);
      return row;
    },

    async createPeriod(row: PeriodInsert): Promise<Period> {
      const [inserted] = await db.insert(periods).values(row).returning();
      return inserted!;
    },

    /** The newest hours first. */
    /** The newest hours first, after skipping the newest `offset`. */
    async recentBatches(limit: number, offset = 0): Promise<Batch[]> {
      return db.select().from(batches).orderBy(desc(batches.t)).limit(limit).offset(offset);
    },

    async countBatches(): Promise<number> {
      const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(batches);
      return row?.n ?? 0;
    },

    /** Batches in any of the given states, oldest first. */
    async batchesWithStatus(statuses: readonly BatchStatus[]): Promise<Batch[]> {
      return db
        .select()
        .from(batches)
        .where(inArray(batches.status, [...statuses]))
        .orderBy(asc(batches.t));
    },

    /** Empties stored response bodies of hours before `beforeT`; their hashes stay. */
    /**
     * Empties old response bodies to save space. Token info and pool bodies stay: they are small
     * and the site needs them for names, logos and prices of old hours.
     */
    async pruneSnapshotBodies(beforeT: number): Promise<void> {
      await db
        .update(snapshots)
        .set({ body: "" })
        .where(
          and(
            lt(snapshots.t, beforeT),
            not(like(snapshots.path, "%/info")),
            sql`${snapshots.path} !~ '/pools/[^/?]+$'`,
          ),
        );
    },

    async insertSnapshots(rows: SnapshotRow[]): Promise<void> {
      if (rows.length > 0) await db.insert(snapshots).values(rows);
    },

    /** Newest successful token info body fetched at or after `sinceSec`, parsed. */
    async latestInfo(token: string, sinceSec: number): Promise<unknown> {
      const [row] = await db
        .select({ body: snapshots.body })
        .from(snapshots)
        .where(
          and(
            eq(snapshots.token, token),
            eq(snapshots.kind, "info"),
            eq(snapshots.status, 200),
            ne(snapshots.body, ""),
            gte(snapshots.fetchedAt, sinceSec),
          ),
        )
        .orderBy(desc(snapshots.fetchedAt))
        .limit(1);
      return row === undefined ? undefined : (JSON.parse(row.body) as unknown);
    },

    /** Every stored response of an hour, in insertion order. */
    async snapshotsFor(t: number): Promise<Snapshot[]> {
      return db.select().from(snapshots).where(eq(snapshots.t, t)).orderBy(asc(snapshots.id));
    },

    async insertCalls(rows: CallInsert[]): Promise<void> {
      if (rows.length > 0) await db.insert(calls).values(rows);
    },

    /** An hour's calls, ordered by variant then token. */
    async callsFor(t: number): Promise<Call[]> {
      return db
        .select()
        .from(calls)
        .where(eq(calls.t, t))
        .orderBy(asc(calls.variant), asc(calls.token));
    },

    async insertOutcomes(rows: OutcomeInsert[]): Promise<void> {
      if (rows.length > 0) await db.insert(outcomes).values(rows);
    },

    /** An hour's outcomes, by token. */
    async outcomesFor(t: number): Promise<Outcome[]> {
      return db.select().from(outcomes).where(eq(outcomes.t, t)).orderBy(asc(outcomes.token));
    },

    /** An analyst's lessons created strictly before `at`, oldest first. */
    async lessonsBefore(analyst: string, at: Date): Promise<Lesson[]> {
      return db
        .select()
        .from(lessons)
        .where(and(eq(lessons.analyst, analyst), lt(lessons.createdAt, at)))
        .orderBy(asc(lessons.id));
    },

    async insertLesson(row: LessonInsert): Promise<Lesson> {
      const [inserted] = await db.insert(lessons).values(row).returning();
      return inserted!;
    },

    /** Settled batches of a period, oldest first. */
    async settledBatches(periodId: number): Promise<Batch[]> {
      return db
        .select()
        .from(batches)
        .where(
          and(eq(batches.periodId, periodId), inArray(batches.status, ["settled", "lessoned"])),
        )
        .orderBy(asc(batches.t));
    },

    async beat(note: string): Promise<void> {
      const at = new Date();
      await db
        .insert(heartbeat)
        .values({ id: 1, at, note })
        .onConflictDoUpdate({ target: heartbeat.id, set: { at, note } });
    },

    async lastBeat(): Promise<{ at: Date; note: string } | undefined> {
      const [row] = await db.select().from(heartbeat).where(eq(heartbeat.id, 1));
      return row;
    },

    async getArenaRound(t: number): Promise<ArenaRound | undefined> {
      const [row] = await db.select().from(arenaRounds).where(eq(arenaRounds.t, t));
      return row;
    },

    /**
     * Creates an hour's round row (it needs `tokens`, `universeHash` and `status`) or updates it.
     * @throws when the row does not exist and the patch cannot create it.
     */
    async upsertArenaRound(t: number, patch: ArenaRoundPatch): Promise<ArenaRound> {
      const [updated] = await db
        .update(arenaRounds)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(arenaRounds.t, t))
        .returning();
      if (updated !== undefined) return updated;
      const { tokens, universeHash, status } = patch;
      if (tokens === undefined || universeHash === undefined || status === undefined)
        throw new Error(`arena round ${t} does not exist yet`);
      const [inserted] = await db
        .insert(arenaRounds)
        .values({ ...patch, t, tokens, universeHash, status })
        .returning();
      return inserted!;
    },

    /** Rounds in any of the given states, oldest first. */
    async arenaRoundsWithStatus(statuses: readonly ArenaRoundStatus[]): Promise<ArenaRound[]> {
      return db
        .select()
        .from(arenaRounds)
        .where(inArray(arenaRounds.status, [...statuses]))
        .orderBy(asc(arenaRounds.t));
    },

    /** Stores an entry; a second row for the same hour and team is ignored, keeping the salt. */
    async insertArenaEntry(row: ArenaEntryInsert): Promise<void> {
      await db.insert(arenaEntries).values(row).onConflictDoNothing();
    },

    /** Records a buyer's decision; false when one for that buyer, team and hour exists. */
    async insertBuyerDecision(row: BuyerDecisionInsert): Promise<boolean> {
      const inserted = await db
        .insert(buyerDecisions)
        .values(row)
        .onConflictDoNothing()
        .returning({ t: buyerDecisions.t });
      return inserted.length > 0;
    },

    async buyerDecisionsFor(t: number): Promise<BuyerDecision[]> {
      return db
        .select()
        .from(buyerDecisions)
        .where(eq(buyerDecisions.t, t))
        .orderBy(asc(buyerDecisions.buyer), asc(buyerDecisions.team));
    },

    /** Every decision from hour t on (a period's first hour), for the buyers' totals. */
    async buyerDecisionsSince(t: number): Promise<BuyerDecision[]> {
      return db
        .select()
        .from(buyerDecisions)
        .where(gte(buyerDecisions.t, t))
        .orderBy(desc(buyerDecisions.t), asc(buyerDecisions.buyer), asc(buyerDecisions.team));
    },

    /** The newest decisions, newest hour first. */
    async buyerDecisions(opts: { limit: number }): Promise<BuyerDecision[]> {
      return db
        .select()
        .from(buyerDecisions)
        .orderBy(desc(buyerDecisions.t), asc(buyerDecisions.buyer), asc(buyerDecisions.team))
        .limit(opts.limit);
    },

    async arenaEntriesFor(t: number): Promise<ArenaEntry[]> {
      return db
        .select()
        .from(arenaEntries)
        .where(eq(arenaEntries.t, t))
        .orderBy(asc(arenaEntries.team));
    },

    async updateArenaEntry(t: number, team: string, patch: ArenaEntryPatch): Promise<void> {
      await db
        .update(arenaEntries)
        .set(patch)
        .where(and(eq(arenaEntries.t, t), eq(arenaEntries.team, team)));
    },

    /** Entries in any of the given states, oldest hour first. */
    async arenaEntriesWithStatus(statuses: readonly ArenaEntryStatus[]): Promise<ArenaEntry[]> {
      return db
        .select()
        .from(arenaEntries)
        .where(inArray(arenaEntries.status, [...statuses]))
        .orderBy(asc(arenaEntries.t), asc(arenaEntries.team));
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
