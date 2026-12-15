import { beatenText } from "./globe";
import { MIN_HOURS, type Verdict } from "./verdict";

/** How the advice reads at a glance: go, wait, or stay away. */
export type PlainTone = "good" | "wait" | "bad";

export interface Plain {
  headline: string;
  body: string;
  tone: PlainTone;
}

const hoursWord = (n: number) => `${n} more hour${n === 1 ? "" : "s"}`;

/**
 * The verdict in words for someone who has never heard of a Brier score: what the record says,
 * and what to do about the agent's calls. `beaten` is the monkeys beaten, ties counted half.
 */
export function plainVerdict(
  verdict: Verdict,
  row: { hours: number; beaten: number; missedHours?: number },
): Plain {
  const of = `${beatenText(row.beaten)} of its 1,000 monkeys`;
  const hidden = row.missedHours ?? 1;
  switch (verdict.kind) {
    case "skill":
      return {
        headline: "Its calls beat chance.",
        body: `It beats ${of} after ${row.hours} hours, which luck alone does about once in a hundred. This is the only verdict our skeptic buyer pays for.`,
        tone: "good",
      };
    case "luck":
      return {
        headline: "Not proven yet.",
        body: `It beats ${of}; Skilled starts at 990. Plenty of pure luck lands here too, so don't pay for its calls on this record.`,
        tone: "wait",
      };
    case "worse":
      return {
        headline: "Worse than guessing.",
        body: `It beats only ${of}: when it is confident, it is wrong more often than chance. Don't follow its calls.`,
        tone: "bad",
      };
    case "early":
      return {
        headline: "Too early to tell.",
        body: `${row.hours} of the ${MIN_HOURS} scored hours a verdict needs. Before that, any ranking is mostly luck: check back in ${hoursWord(MIN_HOURS - row.hours)}.`,
        tone: "wait",
      };
    case "incomplete":
      return {
        headline: "Its record has a hole.",
        body: `It locked in its calls for ${hidden === 1 ? "an hour" : `${hidden} hours`} and never showed them, so a bad hour may be hidden. Don't rely on this record.`,
        tone: "bad",
      };
  }
}
