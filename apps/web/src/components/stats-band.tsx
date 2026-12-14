import type { LandingStat } from "@/lib/landing-stats";
import { Roll } from "./roll";

/**
 * The landing page's band of big numbers: the period's work so far. The digits roll into place
 * at their final width, so nothing around them moves while they do.
 */
export function StatsBand({ stats }: { stats: LandingStat[] }) {
  return (
    <section aria-label="The official period so far" className="border-b border-line py-8">
      <dl className="grid grid-cols-2 gap-y-6 lg:grid-cols-4">
        {stats.map((s, i) => (
          <div
            key={s.label}
            className={`flex flex-col-reverse pr-4 ${i % 2 === 1 ? "border-l border-line pl-4 lg:pl-6" : ""} ${i === 2 ? "lg:border-l lg:pl-6" : ""}`}
          >
            <dt className="mt-1.5 max-w-[15rem] text-xs leading-snug text-ink-2">{s.label}</dt>
            <dd
              className={`font-mono text-3xl font-semibold tracking-tight sm:text-4xl ${i === 2 ? "text-brand" : "text-ink"}`}
            >
              <Roll text={s.value} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
