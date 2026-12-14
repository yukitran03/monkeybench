import type { AgentRow } from "./arena";
import { teamLabel } from "./team-names";

export interface ShareCard {
  name: string;
  verdict: string;
  /** Monkeys beaten out of 1,000, or a dash before the first scored hour. */
  beats: string;
  note: string;
}

/** What a team's share card says. An early or unofficial record says so on the card itself. */
export function shareCard(row: AgentRow, official: boolean): ShareCard {
  return {
    name: teamLabel(row.name, row.house).full,
    verdict:
      row.verdict.kind === "early"
        ? `${row.verdict.label} · ${row.verdict.detail}`
        : row.verdict.label,
    beats: row.percentile === null ? "—" : String(Math.round(row.percentile * 1000)),
    note:
      `${row.hours} hour${row.hours === 1 ? "" : "s"} revealed on Solana, scored by the program on CoinGecko prices` +
      (official ? "" : " · test run, not counted"),
  };
}
