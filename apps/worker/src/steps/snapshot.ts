import {
  merkleRoot,
  sha256Hex,
  snapshotLeaf,
  snapshotPaths,
  type UniverseEntry,
} from "@monkeybench/core";
import type { SnapshotRow } from "@monkeybench/db";
import type { Ctx } from "../ctx";

export { snapshotPaths };

const CONCURRENCY = 8;
const MIN_TOKENS = 3;

/** Runs `fn` over `items` with at most `limit` in flight, keeping input order. */
async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]!);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Fetches every analyst input for the hour's tokens and seals them: each response is stored with
 * its sha256, and the Merkle root of the kept tokens' responses goes on the batch. A token loses
 * its place for all six variants if any of its inputs fails. Below 3 tokens the hour is skipped.
 */
export async function stepSnapshot(ctx: Ctx, T: number): Promise<void> {
  const batch = await ctx.repo.getBatch(T);
  const universe = (batch?.universe ?? []) as UniverseEntry[];
  const requests = universe.flatMap((entry) => snapshotPaths(entry).map((p) => ({ entry, ...p })));

  const rows: SnapshotRow[] = await mapLimit(
    requests,
    CONCURRENCY,
    async ({ entry, kind, path }) => {
      try {
        const res = await ctx.cg.get(path);
        return {
          t: T,
          token: entry.token,
          kind,
          path,
          fetchedAt: res.fetchedAt,
          status: res.status,
          bodySha256: sha256Hex(res.body),
          body: res.body,
        };
      } catch {
        return {
          t: T,
          token: entry.token,
          kind,
          path,
          fetchedAt: ctx.clock.nowSec(),
          status: 0,
          bodySha256: sha256Hex(""),
          body: "",
        };
      }
    },
  );
  await ctx.repo.insertSnapshots(rows);

  const failed = new Set(rows.filter((r) => r.status !== 200).map((r) => r.token));
  const kept = universe.filter((entry) => !failed.has(entry.token));
  if (kept.length < MIN_TOKENS) {
    await ctx.repo.upsertBatch(T, {
      status: "skipped",
      error: `snapshot: only ${kept.length} tokens kept`,
    });
    return;
  }

  const leaves = rows
    .filter((r) => !failed.has(r.token))
    .sort((a, b) => (a.token + a.path < b.token + b.path ? -1 : 1))
    .map((r) => snapshotLeaf(r));
  await ctx.repo.upsertBatch(T, {
    status: "snapshot",
    universe: kept,
    snapshotRoot: merkleRoot(leaves),
  });
}
