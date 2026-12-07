import {
  candlesFrom,
  canonicalJson,
  settleCall,
  sha256Hex,
  type UniverseEntry,
} from "@monkeybench/core";
import type { OutcomeInsert, SnapshotRow } from "@monkeybench/db";
import type { Ctx } from "../ctx";

/** Minute candles from T−19′ through T+60′ for one pool. */
export function settlePath(pool: string, T: number): string {
  return `/onchain/networks/solana/pools/${pool}/ohlcv/minute?aggregate=1&limit=80&before_timestamp=${T + 3660}`;
}

/** The memo that anchors an hour's settlement. */
export function settleMemo(t: number, hash: string): string {
  return `mb1:settle:${t}:${hash}`;
}

/**
 * Settles every token of a committed hour from CoinGecko 1-minute candles, stores the outcomes
 * and the candle responses, and anchors a hash of the settlement on Solana. A token whose candles
 * can't be fetched is void. A failed settle memo is recorded but doesn't block scoring.
 */
export async function stepSettle(ctx: Ctx, T: number): Promise<void> {
  const batch = await ctx.repo.getBatch(T);
  if (batch?.status !== "committed") return;
  const universe = (batch.universe ?? []) as UniverseEntry[];

  const outcomes: OutcomeInsert[] = [];
  const candleRows: SnapshotRow[] = [];
  for (const entry of universe) {
    const path = settlePath(entry.pool, T);
    let body = "";
    let status = 0;
    let fetchedAt = ctx.clock.nowSec();
    try {
      const res = await ctx.cg.get(path);
      ({ body, status, fetchedAt } = res);
    } catch {
      // network failure: the token is void below
    }
    candleRows.push({
      t: T,
      token: entry.token,
      kind: "settle",
      path,
      fetchedAt,
      status,
      bodySha256: sha256Hex(body),
      body,
    });
    const s =
      status === 200
        ? settleCall(candlesFrom(JSON.parse(body) as unknown), T, entry.c)
        : {
            entry: null,
            exit: null,
            ret: null,
            y: null,
            missingMinutes: 61,
            void: true,
            reason: "entry" as const,
          };
    outcomes.push({
      t: T,
      token: entry.token,
      pool: entry.pool,
      c: entry.c,
      ...s,
      reason: s.reason ?? null,
    });
  }
  await ctx.repo.insertSnapshots(candleRows);
  await ctx.repo.insertOutcomes(outcomes);

  const proof = canonicalJson({
    t: T,
    batchMemoSig: batch.memoSig,
    outcomes: outcomes.map((o) => ({
      token: o.token,
      entry: o.entry,
      exit: o.exit,
      c: o.c,
      y: o.y,
      void: o.void,
    })),
    candles: Object.fromEntries(candleRows.map((r) => [r.token, r.bodySha256])),
  });
  const settleHash = sha256Hex(proof);
  let settleSig: string | null = null;
  try {
    settleSig = await ctx.solana.memo(settleMemo(T, settleHash));
  } catch (error) {
    console.error(
      `settle memo for ${T} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  await ctx.repo.upsertBatch(T, {
    status: "settled",
    settledAt: new Date(),
    settleHash,
    settleSig,
  });
}
