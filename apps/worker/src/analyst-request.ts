import { canonicalJson, parseVariant, type Variant } from "@monkeybench/core";
import { ANALYST_LENS, LESSONS_NOTE, SYSTEM_PROMPT } from "./prompts/analysts";

export { parseVariant, VARIANTS, type Variant } from "@monkeybench/core";

/** One token as an analyst sees it. */
export interface TokenInput {
  token: string;
  symbol: string;
  c: number;
  features: unknown;
}

/**
 * The system and user messages for one variant and hour. A memory-off variant ignores `lessons`,
 * so with no lessons both twins get byte-identical requests.
 */
export function buildRequest(
  variant: Variant,
  T: number,
  tokens: readonly TokenInput[],
  lessons: readonly string[],
): { system: string; user: string } {
  const { analyst, memory } = parseVariant(variant);
  const system = `${SYSTEM_PROMPT}\n\n${ANALYST_LENS[analyst]}\n\n${LESSONS_NOTE}`;
  const user = canonicalJson({
    task: "calls",
    window_start_utc: new Date(T * 1000).toISOString(),
    horizon_minutes: 60,
    lessons: memory ? lessons : [],
    tokens: tokens.map((t) => ({ token: t.token, symbol: t.symbol, c: t.c, features: t.features })),
  });
  return { system, user };
}

/** Prompt texts that go into the frozen config hash. */
export function promptTexts(): Record<string, string> {
  return { system: SYSTEM_PROMPT, lessonsNote: LESSONS_NOTE, ...ANALYST_LENS };
}
