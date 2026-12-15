import { scorecardPda } from "@monkeybench/chain";
import { address } from "@solana/kit";
import type { AgentRow } from "@/lib/arena";
import { toDeckTeam, type DeckTeam } from "@/lib/deck";
import { VerdictBadge } from "./verdict-badge";

/** The leaderboard, best first, as the arena deck takes it: scorecard accounts and badges added. */
export async function deckTeams(
  rows: readonly AgentRow[],
  period: { address: string } | null,
): Promise<DeckTeam[]> {
  if (period === null) return [];
  return Promise.all(
    rows.map(async (r, i) => ({
      ...toDeckTeam(r, i + 1, await scorecardPda(address(period.address), address(r.entrant))),
      badge: <VerdictBadge verdict={r.verdict} hours={r.hours} />,
    })),
  );
}
