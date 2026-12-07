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
