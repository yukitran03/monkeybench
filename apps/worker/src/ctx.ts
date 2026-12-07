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
}

/** Everything a worker step needs. */
export interface Ctx {
  cfg: Config;
  cg: CoinGecko;
  repo: Repo;
  provider: Provider;
  solana: Solana;
  clock: Clock;
}
