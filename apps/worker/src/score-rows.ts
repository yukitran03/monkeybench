import type { Outcome as Y, ScoreRow, UniverseEntry } from "@monkeybench/core";
import type { Repo } from "@monkeybench/db";
import { parseVariant, VARIANTS } from "./analyst-request";

/**
 * One score row per (settled hour, variant, token) of a period. A variant without a call that
 * hour is `missed`; a token whose settlement was void is `void` for every variant.
 */
export async function scoreRows(repo: Repo, periodId: number): Promise<ScoreRow[]> {
  const rows: ScoreRow[] = [];
  for (const batch of await repo.settledBatches(periodId)) {
    const tokens = ((batch.universe ?? []) as UniverseEntry[]).map((e) => e.token);
    const outcomes = new Map((await repo.outcomesFor(batch.t)).map((o) => [o.token, o]));
    const calls = new Map(
      (await repo.callsFor(batch.t)).map((c) => [`${c.variant}|${c.token}`, c]),
    );
    for (const variant of VARIANTS) {
      const { analyst, memory } = parseVariant(variant);
      for (const token of tokens) {
        const call = calls.get(`${variant}|${token}`);
        const outcome = outcomes.get(token);
        rows.push({
          t: batch.t,
          memoSig: batch.memoSig ?? "",
          variant,
          analyst,
          memory,
          token,
          p: call?.p ?? null,
          y: (outcome?.y ?? null) as Y | null,
          void: outcome === undefined || outcome.void,
          missed: call === undefined,
        });
      }
    }
  }
  return rows;
}
