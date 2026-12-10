import type { CallRow } from "@monkeybench/core";
import { z } from "zod";
import { buildRequest, parseVariant, type TokenInput, type Variant } from "./analyst-request";
import type { Clock } from "./clock";
import type { Provider } from "./ctx";

/** The JSON shape every analyst must return. Range and coverage are checked after parsing. */
export const CallsSchema = z.object({
  calls: z.array(z.object({ token: z.string(), p: z.number(), reason: z.string() })),
});

const MAX_REASON = 200;

/**
 * Puts the mint address back where a reply named a token by its symbol (any case). A symbol two of
 * the hour's tokens share is left as written, so the check below rejects it.
 */
function withMints(
  reply: z.infer<typeof CallsSchema>,
  tokens: readonly TokenInput[],
): z.infer<typeof CallsSchema> {
  const mints = new Set(tokens.map((t) => t.token));
  const bySymbol = new Map<string, string | null>();
  for (const t of tokens) {
    const key = t.symbol.trim().toLowerCase();
    bySymbol.set(key, bySymbol.has(key) ? null : t.token);
  }
  return {
    calls: reply.calls.map((call) => {
      if (mints.has(call.token)) return call;
      const mint = bySymbol.get(call.token.trim().toLowerCase());
      return mint ? { ...call, token: mint } : call;
    }),
  };
}

/** Checks coverage and range; returns the reason it is invalid, or undefined. */
function invalidReason(
  reply: z.infer<typeof CallsSchema>,
  tokens: readonly TokenInput[],
): string | undefined {
  const expected = new Set(tokens.map((t) => t.token));
  const seen = new Set<string>();
  for (const call of reply.calls) {
    if (!expected.has(call.token)) return `unknown token ${call.token}`;
    if (seen.has(call.token)) return `token ${call.token} twice`;
    seen.add(call.token);
    if (!(call.p >= 0.01 && call.p <= 0.99)) return `p ${call.p} out of range`;
  }
  return seen.size === expected.size ? undefined : `missing ${expected.size - seen.size} tokens`;
}

export interface RunOptions {
  deadlineSec: number;
  clock: Clock;
  retryDelayMs?: number;
}

/**
 * Asks one variant for its calls and validates them: every token exactly once, p in [0.01, 0.99].
 * Retries until `deadlineSec`, then throws, and the variant counts as missed for the hour.
 */
export async function runVariant(
  provider: Provider,
  variant: Variant,
  T: number,
  tokens: readonly TokenInput[],
  lessons: readonly string[],
  options: RunOptions,
): Promise<CallRow[]> {
  const { system, user } = buildRequest(variant, T, tokens, lessons);
  const { analyst, memory } = parseVariant(variant);
  let lastProblem = "no attempt";
  while (options.clock.nowSec() < options.deadlineSec) {
    try {
      const parsed = CallsSchema.safeParse(await provider.callJson(system, user, CallsSchema));
      if (!parsed.success) {
        lastProblem = "reply does not match the schema";
      } else {
        const reply = withMints(parsed.data, tokens);
        const problem = invalidReason(reply, tokens);
        if (problem === undefined) {
          const byToken = new Map(reply.calls.map((c) => [c.token, c]));
          return tokens.map(({ token }) => {
            const call = byToken.get(token)!;
            return {
              variant,
              analyst,
              memory,
              token,
              p: call.p,
              reason: call.reason.slice(0, MAX_REASON),
            };
          });
        }
        lastProblem = problem;
      }
    } catch (error) {
      lastProblem = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, options.retryDelayMs ?? 5_000));
  }
  throw new Error(`${variant}: missed the deadline (${lastProblem})`);
}
