import {
  digestFlow,
  digestMomentum,
  digestSafety,
  merkleRoot,
  sha256Hex,
  type CallRow,
  type UniverseEntry,
} from "@monkeybench/core";
import type { Snapshot } from "@monkeybench/db";
import { parseVariant, VARIANTS, type TokenInput } from "../analyst-request";
import type { Ctx } from "../ctx";
import type { AnalystName } from "../prompts/analysts";
import { runVariant } from "../run-variant";

const DEADLINE_BEFORE_T_SEC = 4 * 60;
const ANALYSTS: AnalystName[] = ["flow", "safety", "momentum"];

/** Parsed body of the token's response whose path matches `test`, or null. */
function body(rows: readonly Snapshot[], token: string, test: (path: string) => boolean): unknown {
  const row = rows.find((r) => r.token === token && r.status === 200 && test(r.path));
  return row === undefined ? null : (JSON.parse(row.body) as unknown);
}

/** Each analyst's view of the hour's tokens, built from the sealed snapshots. */
export function analystInputs(
  universe: readonly UniverseEntry[],
  rows: readonly Snapshot[],
): Record<AnalystName, TokenInput[]> {
  const view = (features: (token: string) => unknown) =>
    universe.map((e) => ({
      token: e.token,
      symbol: e.symbol,
      c: e.c,
      features: features(e.token),
    }));
  return {
    flow: view((t) =>
      digestFlow(
        body(rows, t, (p) => /\/pools\/[^/]+$/.test(p)),
        body(rows, t, (p) => p.endsWith("/trades")),
        body(rows, t, (p) => p.endsWith("/top_traders")),
      ),
    ),
    safety: view((t) =>
      digestSafety(
        body(rows, t, (p) => p.endsWith("/info")),
        body(rows, t, (p) => p.endsWith("/top_holders")),
      ),
    ),
    momentum: view((t) =>
      digestMomentum(
        body(rows, t, (p) => p.includes("/ohlcv/minute")),
        body(rows, t, (p) => p.includes("/ohlcv/hour")),
      ),
    ),
  };
}

/**
 * Runs the six variants in parallel on the sealed inputs. Memory variants see their analyst's
 * lessons written before now; the twins see none. Each variant retries until T−4′; one that
 * still fails is recorded in `error` and the rest are stored. With no calls at all the hour is missed.
 */
export async function stepAnalysts(
  ctx: Ctx,
  T: number,
  options: { retryDelayMs?: number } = {},
): Promise<void> {
  const batch = await ctx.repo.getBatch(T);
  const universe = (batch?.universe ?? []) as UniverseEntry[];
  const inputs = analystInputs(universe, await ctx.repo.snapshotsFor(T));

  const at = new Date(ctx.clock.nowSec() * 1000);
  const lessonSetHashes: Record<string, string> = {};
  const lessonTexts: Record<string, string[]> = {};
  for (const analyst of ANALYSTS) {
    const lessons = await ctx.repo.lessonsBefore(analyst, at);
    lessonTexts[analyst] = lessons.map((l) => l.text);
    lessonSetHashes[analyst] =
      lessons.length === 0 ? sha256Hex("") : merkleRoot(lessons.map((l) => l.hash));
  }

  const results = await Promise.allSettled(
    VARIANTS.map((variant) => {
      const { analyst } = parseVariant(variant);
      return runVariant(ctx.provider, variant, T, inputs[analyst], lessonTexts[analyst] ?? [], {
        deadlineSec: T - DEADLINE_BEFORE_T_SEC,
        clock: ctx.clock,
        retryDelayMs: options.retryDelayMs,
      });
    }),
  );

  const calls: CallRow[] = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const missed = results.flatMap((r) =>
    r.status === "rejected" ? [String((r.reason as Error).message)] : [],
  );
  await ctx.repo.insertCalls(calls.map((call) => ({ t: T, ...call })));

  const error = missed.length > 0 ? `missed: ${missed.join("; ")}` : null;
  if (calls.length === 0) {
    await ctx.repo.upsertBatch(T, { status: "missed", error: error ?? "no calls" });
    return;
  }
  await ctx.repo.upsertBatch(T, { status: "analyzed", lessonSetHashes, error });
}
