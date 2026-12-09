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
  /** Mean monkeys beaten (of 1,000, ties counted half) per scored bought hour. */
  monkeysBeaten: number | null;
}

/**
 * What each buyer spent and what it got: the quality comes from the program's own score of each
 * bought hour (its Entry), so it can be checked on chain.
 */
export function buyerSummary(
  decisions: readonly BuyerDecision[],
  entries: readonly EntryAccount[],
  teams: readonly { address: string; authority: string }[],
): BuyerSummary[] {
  // By wallet: anyone can register a team under the same name, nobody else holds its wallet.
  const entrantOf = new Map(teams.map((t) => [t.authority, t.address]));
  const entryAt = new Map(entries.map((e) => [`${e.entrant}:${e.t}`, e]));
  return BUYERS.map((buyer) => {
    const mine = decisions.filter((d) => d.buyer === buyer);
    const paid = mine.filter((d) => d.decision === "paid");
    let hoursScored = 0;
    let calls = 0;
    let brierSum = 0;
    let monkeys = 0;
    for (const d of paid) {
      const e = entryAt.get(`${entrantOf.get(d.wallet)}:${d.t}`);
      if (e === undefined || e.forfeited || e.scored === 0) continue;
      hoursScored++;
      calls += e.scored;
      brierSum += e.brierHour;
      monkeys += e.monkeysWorseHour + e.monkeysTiedHour / 2;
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

export interface Spend {
  usdc: number;
  n: number;
}

export interface SpendRow {
  /** What the chain said of the team that hour: "Skilled", "No edge yet", "Too early", … */
  verdict: string;
  naive: Spend;
  skeptic: Spend;
}

const VERDICT_ORDER = ["Skilled", "No edge yet", "Worse than luck", "Too early", "Incomplete"];
const NOT_CHECKED = "Not checked";

/**
 * Where each buyer's money went, by what the chain said of the team when it was bought. The
 * skeptic's decision for the same team and hour is that record: it tries to pay only when the
 * scorecard says Skilled, and otherwise refuses with the verdict ("No edge yet: beats …").
 * The Skilled row is always there, so the two buyers can be compared even before anyone is.
 */
export function spendByVerdict(decisions: readonly BuyerDecision[]): SpendRow[] {
  const said = new Map<string, string>();
  for (const d of decisions) {
    if (d.buyer !== "skeptic") continue;
    const verdict =
      d.decision === "refused" ? d.reason?.split(":")[0]?.trim() || "Not Skilled" : "Skilled";
    said.set(`${d.t}:${d.wallet}`, verdict);
  }
  // In millionths of a USDC, so adding cents leaves no floating-point dust.
  const micro = new Map<string, { naive: Spend; skeptic: Spend }>([
    ["Skilled", { naive: { usdc: 0, n: 0 }, skeptic: { usdc: 0, n: 0 } }],
  ]);
  for (const d of decisions) {
    if (d.decision !== "paid" || (d.buyer !== "naive" && d.buyer !== "skeptic")) continue;
    const verdict = said.get(`${d.t}:${d.wallet}`) ?? NOT_CHECKED;
    const row = micro.get(verdict) ?? { naive: { usdc: 0, n: 0 }, skeptic: { usdc: 0, n: 0 } };
    row[d.buyer].usdc += Math.round(Number(d.amountUsdc ?? 0) * 1e6);
    row[d.buyer].n += 1;
    micro.set(verdict, row);
  }
  const rank = (v: string) =>
    v === NOT_CHECKED ? Infinity : VERDICT_ORDER.indexOf(v) + 1 || VERDICT_ORDER.length + 1;
  return [...micro]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([verdict, row]) => ({
      verdict,
      naive: { usdc: row.naive.usdc / 1e6, n: row.naive.n },
      skeptic: { usdc: row.skeptic.usdc / 1e6, n: row.skeptic.n },
    }));
}

export interface BuyersView {
  summary: BuyerSummary[];
  decisions: BuyerDecision[];
  error: string | null;
}

/**
 * The buyers' records in the current period, every one of them (a test run is shown apart, never
 * counted with the official hours), joined with that period's entries on chain.
 */
export async function loadBuyers(repo: Repo | null): Promise<BuyersView> {
  const none = { summary: buyerSummary([], [], []), decisions: [], error: null };
  if (repo === null) return none;
  const period = await arenaPeriod(repo);
  if (period === null) return none;
  // Empty until the worker has migrated the table, rather than an error page.
  const decisions = await repo.buyerDecisionsSince(period.startT).catch(() => []);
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
