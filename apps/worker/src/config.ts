import { z } from "zod";

const schema = z.object({
  COINGECKO_API_KEY: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  SOLANA_RPC_URL: z.url().default("https://api.devnet.solana.com"),
  COMMITTER_SECRET: z.string().min(1).optional(),
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(8080),
  /** Where the teams' calls are sold over x402 (the web). */
  X402_SELLER_URL: z.url().default("https://monkeybenchweb-production.up.railway.app"),
});

export type Config = z.infer<typeof schema>;

/**
 * Reads the worker's settings from the environment.
 * @throws naming the missing or invalid variables, never their values.
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const present = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const parsed = schema.safeParse(present);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`config: missing or invalid ${names.join(", ")}`);
  }
  return parsed.data;
}
