import { periodPda } from "@monkeybench/chain";
import type { Repo } from "@monkeybench/db";
import {
  agentCard,
  arenaReader,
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

export interface ArenaPeriod {
  address: string;
  official: boolean;
  startT: number;
}

/** The period the arena pages show: the newest one with a first hour on chain. */
export async function arenaPeriod(repo: Repo | null): Promise<ArenaPeriod | null> {
  const period = repo ? await repo.currentPeriod() : undefined;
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
  const period = await arenaPeriod(repo);
  if (period === null) return { period, rows: [], last: null, error: null };
  try {
    const reader = arenaReader(RPC_URL);
    const [rows, last] = await Promise.all([
      cached(`arena:${period.address}`, TTL_MS, () => leaderboard(reader, period.address, nowSec)),
      cached(`last:${period.address}`, TTL_MS, () => lastHour(reader, period.address)),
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
  const period = await arenaPeriod(repo);
  if (period === null) return { period, card: null, error: null };
  try {
    const card = await cached(`agent:${period.address}:${wallet}`, TTL_MS, () =>
      agentCard(arenaReader(RPC_URL), wallet, period.address, nowSec),
    );
    return { period, card, error: null };
  } catch (error) {
    return { period, card: null, error: error instanceof Error ? error.message : String(error) };
  }
}
