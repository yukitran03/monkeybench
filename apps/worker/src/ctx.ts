import type { Repo } from "@monkeybench/db";
import type { z } from "zod";
import type { Clock } from "./clock";
import type { CoinGecko } from "./coingecko";
import type { Config } from "./config";

/** An LLM that returns JSON for a zod schema. The caller validates the result again. */
export interface Provider {
  name: "anthropic" | "fake";
  callJson(system: string, user: string, schema: z.ZodType): Promise<unknown>;
}

/** Which on-chain Period an hour is sealed under: its config hash and first hour. */
export interface PeriodRef {
  configHash: string;
  startT: number;
}

export interface OpenPeriodInput {
  configHash: string;
  /** SHA-256 of PREREGISTRATION.md for an official period; null (zeros) for a shakedown. */
  preregHash: string | null;
  startT: number;
  official: boolean;
  memo: string | null;
}

/**
 * The committer's side of Solana. Every program call goes out in one transaction with its memo,
 * so the memo stays readable on an explorer; there is no memo-only fallback.
 */
export interface Solana {
  address: string;
  memo(text: string): Promise<string>;
  /** Seals the house commitment for hour `t` in the seal program. Returns the signature. */
  seal(input: { t: number; hashHex: string; period: PeriodRef; memo: string }): Promise<string>;
  /** Anchors the hour's settlement hash in the seal program. Returns the signature. */
  settle(input: { t: number; hashHex: string; memo: string }): Promise<string>;
  /**
   * Opens a Period on chain and returns the signature that created it, also when the identical
   * Period was already there. Throws when a different one holds its address.
   */
  openPeriod(input: OpenPeriodInput): Promise<string>;
  /** Registers the house team once; does nothing when it exists. */
  ensureHouse(): Promise<void>;

  // Arena. Teams are the house variants and the example agent, each with its own wallet.

  /** Fixes hour `t`'s tokens (Round order), pools and cost thresholds on chain before t. */
  openRound(input: {
    t: number;
    tokens: string[];
    pools: string[];
    cost: number[];
    universeHashHex: string;
  }): Promise<string>;
  /** What the team's Scorecard in the period says, for its verdict; null before its first hour. */
  teamCard(
    team: string,
    period: PeriodRef,
  ): Promise<{ hours: number; missedHours: number; percentile: number | null } | null>;
  /** The team's Seal of hour `t` on chain, or null when it has not landed. */
  sealOf(
    team: string,
    t: number,
  ): Promise<{ commitmentHex: string; entrant: string; period: string } | null>;
  /** The universe hash of hour `t`'s Round account on chain, or null when there is none. */
  roundUniverseHash(t: number): Promise<string | null>;
  /** Posts hour `t`'s CoinGecko prices (0 and 0 for a void token). */
  postOutcomes(input: {
    t: number;
    entry: number[];
    exit: number[];
    voidMask: number;
    candlesHashHex: string;
  }): Promise<string>;
  /** Registers the team once and tops up its wallet; returns its wallet address. */
  ensureTeam(team: string): Promise<string>;
  /** The team's entrant address (its PDA). */
  teamEntrant(team: string): Promise<string>;
  /** Seals the team's commitment for hour `t` from its own wallet. */
  sealEntry(input: {
    team: string;
    t: number;
    commitmentHex: string;
    period: PeriodRef;
  }): Promise<string>;
  /** Reveals the team's hour, opening the scorecard of the seal's period first if needed. */
  revealEntry(input: { team: string; t: number; ps: number[]; saltHex: string }): Promise<string>;
  /** Seals of hour `t` by teams other than the house that have neither a reveal nor a forfeit. */
  unrevealedSeals(t: number): Promise<{ seal: string; entrant: string; period: string }[]>;
  /** Forfeits an unrevealed seal, opening its scorecard first if needed. */
  forfeit(input: { seal: string; entrant: string; period: string; t: number }): Promise<string>;
}

/**
 * Pays for a URL over x402 from a buyer's wallet. Returns the body and the settlement
 * transaction; throws when the payment or the paid request fails.
 */
export type PayFn = (
  buyer: "skeptic" | "naive",
  url: string,
  /** The team's wallet: the only address the buyer will pay. */
  payTo: string,
) => Promise<{ body: unknown; txSig: string }>;

/** Everything a worker step needs. */
export interface Ctx {
  cfg: Config;
  cg: CoinGecko;
  repo: Repo;
  provider: Provider;
  solana: Solana;
  clock: Clock;
  /** The buyers' x402 payments; null when there is no committer key to derive their wallets. */
  pay: PayFn | null;
}
