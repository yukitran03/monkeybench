import type { EntryAccount } from "@monkeybench/chain";
import type { BuyerDecision, Repo } from "@monkeybench/db";
import { arenaPeriod, RPC_URL } from "./arena-data";
import { arenaReader } from "./arena";
import { cached } from "./db";

export const BUYERS = ["skeptic", "naive"] as const;
const UNIT = 100_000_000;

export interface BuyerSummary {
  buyer: (typeof BUYERS)[number];
  paid: number;
  spentUsdc: number;
  refused: number;
  failed: number;
  /** Purchases whose calls did not hash to the team's seal on chain. */
  unverified: number;
  /** Bought hours the team has revealed, so the program has scored them. */
  hoursScored: number;
  calls: number;
  /** Brier of every bought call the program scored; null before the first. */
  brier: number | null;
  /** Mean monkeys beaten (of 1,000) per scored bought hour. */
  monkeysBeaten: number | null;
}

/**
 * What each buyer spent and what it got: the quality comes from the program's own score of each
 * bought hour (its Entry), so it can be checked on chain.
 */
export function buyerSummary(
  decisions: readonly BuyerDecision[],
  entries: readonly EntryAccount[],
  teams: readonly { address: string; name: string }[],
): BuyerSummary[] {
  const entrantOf = new Map(teams.map((t) => [t.name, t.address]));
  const entryAt = new Map(entries.map((e) => [`${e.entrant}:${e.t}`, e]));
  return BUYERS.map((buyer) => {
    const mine = decisions.filter((d) => d.buyer === buyer);
    const paid = mine.filter((d) => d.decision === "paid");
    let hoursScored = 0;
    let calls = 0;
    let brierSum = 0;
    let monkeys = 0;
    for (const d of paid) {
      const e = entryAt.get(`${entrantOf.get(d.team)}:${d.t}`);
      if (e === undefined || e.forfeited || e.scored === 0) continue;
      hoursScored++;
      calls += e.scored;
      brierSum += e.brierHour;
      monkeys += e.monkeysWorseHour;
    }
    return {
      buyer,
      paid: paid.length,
      spentUsdc: paid.reduce((s, d) => s + Number(d.amountUsdc ?? 0), 0),
      refused: mine.filter((d) => d.decision === "refused").length,
      failed: mine.filter((d) => d.decision === "failed").length,
      unverified: paid.filter((d) => d.verified === false).length,
      hoursScored,
      calls,
      brier: calls === 0 ? null : brierSum / UNIT / calls,
      monkeysBeaten: hoursScored === 0 ? null : monkeys / hoursScored,
    };
  });
}

export interface BuyersView {
  summary: BuyerSummary[];
  decisions: BuyerDecision[];
  error: string | null;
}

/** The buyers' records joined with the current period's entries on chain. */
export async function loadBuyers(repo: Repo | null): Promise<BuyersView> {
  if (repo === null) return { summary: buyerSummary([], [], []), decisions: [], error: null };
  // Empty until the worker has migrated the table, rather than an error page.
  const decisions = await repo.buyerDecisions({ limit: 2000 }).catch(() => []);
  const period = await arenaPeriod(repo);
  if (period === null) return { summary: buyerSummary(decisions, [], []), decisions, error: null };
  try {
    const reader = arenaReader(RPC_URL);
    const [entries, teams] = await cached(`buyers:${period.address}`, 60_000, () =>
      Promise.all([reader.periodEntries(period.address), reader.entrants()]),
    );
    return { summary: buyerSummary(decisions, entries, teams), decisions, error: null };
  } catch (error) {
    return {
      summary: buyerSummary(decisions, [], []),
      decisions,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
