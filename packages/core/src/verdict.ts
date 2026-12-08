/**
 * What a team's record says, in words. The program's monkey percentile is a permutation test:
 * a team with no skill beats 990 or more of its 1,000 monkeys about once in a hundred. Simulated
 * on the arena's numbers (6 scored tokens an hour), a no-skill team crosses 990 at some hour of
 * a 24–120 hour window about 5% of the time, against 15% for 950; a weakly skilled one reaches
 * 990 by 24 hours in most runs. Hence 24 hours and 990.
 */
export const MIN_HOURS = 24;
export const SKILL_AT = 0.99;
export const WORSE_AT = 0.01;

export type VerdictKind = "skill" | "luck" | "worse" | "early" | "incomplete";

export interface Verdict {
  kind: VerdictKind;
  label: string;
  detail: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function verdict(row: {
  hours: number;
  percentile: number | null;
  missedHours: number;
}): Verdict {
  // A team that leaves a sealed hour unrevealed could be hiding its bad hours, which the monkey
  // percentile (revealed hours only) cannot see.
  if (row.missedHours > 0)
    return {
      kind: "incomplete",
      label: "Incomplete",
      detail: `${plural(row.missedHours, "sealed hour")} never revealed`,
    };
  if (row.hours < MIN_HOURS || row.percentile === null)
    return { kind: "early", label: "Too early", detail: `${row.hours} of ${MIN_HOURS} hours` };
  const beats = `beats ${Math.round(row.percentile * 1000)} of 1,000 monkeys`;
  if (row.percentile >= SKILL_AT) return { kind: "skill", label: "Skilled", detail: beats };
  if (row.percentile <= WORSE_AT) return { kind: "worse", label: "Worse than luck", detail: beats };
  return { kind: "luck", label: "No edge yet", detail: beats };
}

/** Teams with a verdict first, then those too early to judge, then incomplete ones. */
export const TIER: Record<VerdictKind, number> = {
  skill: 0,
  luck: 0,
  worse: 0,
  early: 1,
  incomplete: 2,
};
