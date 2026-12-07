import { FlaskConical } from "lucide-react";
import type { PeriodKind } from "@/lib/data";

const TEXT: Record<Exclude<PeriodKind, "official">, string> = {
  shakedown: "Shakedown · not counted",
  sample: "Sample data · not real results",
};

/** Marks scores that are not from the official period, so nobody reads them as the result. */
export function PeriodBadge({ kind }: { kind: PeriodKind | undefined }) {
  if (kind === undefined || kind === "official") return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-semibold text-[#8a6400]">
      <FlaskConical className="size-3" aria-hidden />
      {TEXT[kind]}
    </span>
  );
}
