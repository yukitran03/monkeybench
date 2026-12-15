import type { Repo } from "@monkeybench/db";
import { loadLeaderboard } from "./arena-data";
import { loadBuyers } from "./buyers";
import { loadHome } from "./data";
import { cached, getRepo } from "./db";

/**
 * The landing page's database view. It shows the 1,000-monkey board only when the chain's board
 * could not be read (the Highlights fallback), so that costly board is scored only then.
 */
export function landingHome(repo: Repo, nowSec: number, withBoard = false) {
  return withBoard
    ? cached("home", 30_000, () => loadHome(repo, nowSec))
    : cached("home-lite", 30_000, () => loadHome(repo, nowSec, 0));
}

/**
 * Asks for what the landing, /agents and /buyers pages read, through the same cache keys they use,
 * so a stale entry starts its reload now rather than when a visitor arrives. Team pages share these
 * chain reads too (lib/arena-data.ts).
 */
export async function warmPages(): Promise<void> {
  const repo = getRepo();
  if (repo === null) return;
  const now = Math.floor(Date.now() / 1000);
  await Promise.allSettled([landingHome(repo, now), loadLeaderboard(repo, now), loadBuyers(repo)]);
}
