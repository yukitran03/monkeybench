import { canonicalJson } from "@monkeybench/core";
import { ANALYST_LENS, LESSONS_NOTE, SYSTEM_PROMPT, type AnalystName } from "./prompts/analysts";

/** Three analysts, each with memory (+mem) and a memory-off twin (-mem). */
export const VARIANTS = [
  "flow+mem",
  "flow-mem",
  "safety+mem",
  "safety-mem",
  "momentum+mem",
  "momentum-mem",
] as const;
export type Variant = (typeof VARIANTS)[number];

export function parseVariant(variant: Variant): { analyst: AnalystName; memory: boolean } {
  const [analyst, suffix] = variant.split(/(?=[+-]mem$)/) as [AnalystName, string];
  return { analyst, memory: suffix === "+mem" };
}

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
