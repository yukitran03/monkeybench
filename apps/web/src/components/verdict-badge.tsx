import { MIN_HOURS, type Verdict, type VerdictKind } from "@/lib/verdict";

/** Colour follows the verdict, not the raw number: one good hour is not shown as green. */
export const TONE: Record<VerdictKind, { badge: string; bar: string; pill: string }> = {
  skill: {
    badge: "border-transparent bg-brand text-accent-foreground",
    bar: "bg-brand",
    pill: "bg-brand-soft text-brand",
  },
  luck: { badge: "border-line bg-wash text-ink-2", bar: "bg-ink-3", pill: "bg-wash text-ink" },
  worse: {
    badge: "border-transparent bg-down/10 text-down",
    bar: "bg-down",
    pill: "bg-down/10 text-down",
  },
  early: {
    badge: "border-dashed border-line text-ink-3",
    bar: "bg-ink-3/60",
    pill: "bg-wash text-ink-2",
  },
  incomplete: {
    badge: "border-transparent bg-warning/15 text-warn-ink",
    bar: "bg-ink-3/60",
    pill: "bg-wash text-ink-2",
  },
};

/** "Skilled", "No edge yet", "Too early · 3/24h"…: the record in two or three words. */
export function VerdictBadge({ verdict, hours }: { verdict: Verdict; hours: number }) {
  return (
    <span
      title={verdict.detail}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE[verdict.kind].badge}`}
    >
      {verdict.label}
      {verdict.kind === "early" ? (
        <span className="font-mono font-normal tabular-nums">
          {hours}/{MIN_HOURS}h
        </span>
      ) : null}
    </span>
  );
}

/** One plain sentence on what the verdict means for this team. */
export function verdictSentence(verdict: Verdict, hours: number): string {
  switch (verdict.kind) {
    case "skill":
      return `After ${hours} revealed hours it ${verdict.detail}. Luck alone gets that far about once in a hundred.`;
    case "luck":
      return `After ${hours} revealed hours it ${verdict.detail}, inside the range luck produces. Skilled starts at 990.`;
    case "worse":
      return `It ${verdict.detail}: its confidence points the wrong way more often than chance would.`;
    case "early":
      return `${hours} of the ${MIN_HOURS} revealed hours needed before the record says anything. Until then the ranking is mostly luck.`;
    case "incomplete":
      return `${verdict.detail[0]!.toUpperCase()}${verdict.detail.slice(1)}, so the record cannot rule out hidden bad hours.`;
  }
}
