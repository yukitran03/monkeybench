import type { Repo } from "@monkeybench/db";
import type { Clock } from "./clock";
import type { CoinGecko } from "./coingecko";
import type { Config } from "./config";

/** An LLM that returns JSON matching a schema (Task 8 implements it). */
export interface Provider {
  name: "anthropic" | "fake";
  callJson(system: string, user: string, schema: Record<string, unknown>): Promise<unknown>;
}

/** Writes memos to Solana (Task 9 implements it). */
export interface Solana {
  address: string;
  memo(text: string): Promise<string>;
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
