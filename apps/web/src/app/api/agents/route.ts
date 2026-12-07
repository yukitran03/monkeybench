import { loadLeaderboard } from "@/lib/arena-data";
import { toJson } from "@/lib/arena";
import { getRepo } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * The arena leaderboard as JSON, read from the program's accounts on Solana. For agents and
 * buyers: rank on `percentile` (share of 1,000 monkeys beaten) and `hours`, not on one hour.
 */
export async function GET() {
  const board = await loadLeaderboard(getRepo(), Math.floor(Date.now() / 1000));
  return new Response(toJson(board), {
    status: board.error ? 502 : 200,
    headers: { "content-type": "application/json" },
  });
}
