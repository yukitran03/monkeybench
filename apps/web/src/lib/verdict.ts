// The verdict lives in core, so the worker's buyers judge teams exactly as the site does.
export { MIN_HOURS, SKILL_AT, TIER, WORSE_AT, verdict } from "@monkeybench/core";
export type { Verdict, VerdictKind } from "@monkeybench/core";

/**
 * How often a team with no skill reads Skilled at some hour of a five-day window, when the
 * verdict is looked at every hour: about 5% in the simulation behind core's thresholds (6 tokens
 * an hour) and 6–7% in an independent rerun (6 and 10 tokens). At any single look it is about 1%.
 */
export const LUCKY_OVER_FIVE_DAYS = 0.06;

/** Skilled verdicts that luck alone would hand out over five days among `judged` no-skill teams. */
export function luckySkilled(judged: number): number {
  return judged * LUCKY_OVER_FIVE_DAYS;
}
