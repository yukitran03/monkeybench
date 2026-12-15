import type { ReactNode } from "react";
import type { AgentRow } from "./arena";
import { fmtBrier } from "./format";
import { beatenText, monkeyCounts, type MonkeyCounts } from "./globe";
import { plainVerdict, type Plain } from "./plain";
import { teamLabel } from "./team-names";

/** One team as the arena deck shows it. Worked out on the server; the deck only switches. */
export interface DeckTeam {
  wallet: string;
  rank: number;
  title: string;
  tag: string | null;
  house: boolean;
  verdictLabel: string;
  verdictKind: string;
  plain: Plain;
  counts: MonkeyCounts | null;
  /** Monkeys beaten, ties counted half (so 989.5 can happen); null before the first scored call. */
  beaten: number | null;
  /** The same, printed: "852", "989.5", or "—". */
  beatenText: string;
  brier: string;
  hours: number;
  missedHours: number;
  scorecardUrl: string;
  /** The verdict badge, rendered on the server. */
  badge?: ReactNode;
}

/** A leaderboard row for the deck: its place, plain words, monkey counts and scorecard link. */
export function toDeckTeam(row: AgentRow, rank: number, scorecard: string): DeckTeam {
  const label = teamLabel(row.name, row.house);
  const beaten = row.percentile === null ? null : Math.round(row.percentile * 2000) / 2;
  return {
    wallet: row.wallet,
    rank,
    title: label.title,
    tag: label.tag,
    house: row.house,
    verdictLabel: row.verdict.label,
    verdictKind: row.verdict.kind,
    plain: plainVerdict(row.verdict, {
      hours: row.hours,
      beaten: beaten ?? 0,
      missedHours: row.missedHours,
    }),
    counts: monkeyCounts(row),
    beaten,
    beatenText: beaten === null ? "—" : beatenText(beaten),
    brier: fmtBrier(row.brier),
    hours: row.hours,
    missedHours: row.missedHours,
    scorecardUrl: `https://explorer.solana.com/address/${scorecard}?cluster=devnet`,
  };
}

/** Which team the deck opens on: the one named in ?team=, else the best. */
export function deckStart(
  teams: readonly { wallet: string }[],
  param: string | string[] | undefined,
): number {
  const wallet = Array.isArray(param) ? param[0] : param;
  const i = wallet === undefined ? -1 : teams.findIndex((t) => t.wallet === wallet);
  return Math.max(0, i);
}
