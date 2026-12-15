import { periodPda } from "@monkeybench/chain";
import type { Repo } from "@monkeybench/db";
import {
  agentCard,
  arenaReader,
  cachedReader,
  lastHour,
  leaderboard,
  type AgentHour,
  type AgentRow,
  type LastHour,
} from "./arena";
import { cached } from "./db";
import { isAddress } from "@solana/kit";

/** A team's wallet from the URL, or null: nothing else reaches the RPC. */
export function walletParam(raw: string): string | null {
  return isAddress(raw) ? raw : null;
}

/** The Solana RPC the site reads the arena from. */
export const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const TTL_MS = 60_000;

/**
 * The one reader every page uses: each kind of account read at most once a minute, shared by the
 * board, the last hour, the buyers and the teams' pages, and served from the last good read when
 * the RPC answers 429 (lib/db.ts).
 */
export const arenaReads = cachedReader(arenaReader(RPC_URL), TTL_MS, cached);

export interface ArenaPeriod {
  address: string;
  official: boolean;
  startT: number;
}

/** Outcomes go up at T+65′: the newest hour that can have revealed entries. */
const SETTLED_AFTER_SEC = 65 * 60;

/**
 * The period the arena pages show: the one that owns the newest settled hour, so a new period's
 * board takes over once its first hour has outcomes instead of standing empty until then. A lone
 * period shows at once.
 */
export async function arenaPeriod(
  repo: Repo | null,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<ArenaPeriod | null> {
  if (repo === null) return null;
  const settled = Math.floor((nowSec - SETTLED_AFTER_SEC) / 3600) * 3600;
  const period = (await repo.periodForHour(settled)) ?? (await repo.currentPeriod());
  if (period === undefined || period.startT == null) return null;
  return {
    address: await periodPda(period.configHash, period.startT),
    official: period.official,
    startT: period.startT,
  };
}

export interface ArenaBoard {
  period: ArenaPeriod | null;
  rows: AgentRow[];
  /** Each team's result in the newest revealed hour. */
  last: LastHour | null;
  /** Set when the chain could not be read; the page says so instead of showing nothing. */
  error: string | null;
}

export async function loadLeaderboard(repo: Repo | null, nowSec: number): Promise<ArenaBoard> {
  const period = await arenaPeriod(repo, nowSec);
  if (period === null) return { period, rows: [], last: null, error: null };
  try {
    const [rows, last] = await Promise.all([
      leaderboard(arenaReads, period.address, nowSec),
      lastHour(arenaReads, period.address),
    ]);
    return { period, rows, last, error: null };
  } catch (error) {
    return {
      period,
      rows: [],
      last: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function loadAgent(
  repo: Repo | null,
  wallet: string,
  nowSec: number,
): Promise<{
  period: ArenaPeriod | null;
  card: { row: AgentRow; hours: AgentHour[] } | null;
  error: string | null;
}> {
  const period = await arenaPeriod(repo, nowSec);
  if (period === null) return { period, card: null, error: null };
  try {
    const card = await cached(`agent:${period.address}:${wallet}`, TTL_MS, () =>
      agentCard(arenaReads, wallet, period.address, nowSec),
    );
    return { period, card, error: null };
  } catch (error) {
    return { period, card: null, error: error instanceof Error ? error.message : String(error) };
  }
}
