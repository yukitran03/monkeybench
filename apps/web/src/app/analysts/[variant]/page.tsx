import { twinOf } from "@monkeybench/core";
import { IconFlask, IconNotes } from "@/components/icons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnalystIcon, MemoryChip } from "@/components/analysts-table";
import { CallsTable } from "@/components/calls-table";
import { Empty } from "@/components/empty";
import { Galton } from "@/components/galton";
import { ANALYST_ABOUT, parseVariantParam } from "@/lib/analysts";
import { loadAnalystPair } from "@/lib/data";
import { cached, getRepo } from "@/lib/db";
import { analystLabel, fmtBrier, fmtPercentile, utcDateHour } from "@/lib/format";

export const dynamic = "force-dynamic";

function Stat({ label, value, tone }: { label: string; value: string; tone?: "up" | "down" }) {
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="text-xs text-ink-3">{label}</div>
      <div
        className={`mt-1 font-mono text-2xl font-semibold ${tone === "up" ? "text-up" : tone === "down" ? "text-down" : ""}`}
      >
        {value}
      </div>
    </div>
  );
}

export default async function AnalystPage({ params }: { params: Promise<{ variant: string }> }) {
  const variant = parseVariantParam((await params).variant);
  if (variant === null) notFound();
  const repo = getRepo();
  if (repo === null)
    return (
      <section className="py-8">
        <Empty title="No data yet">
          This analyst&apos;s page fills in once the benchmark runs.
        </Empty>
      </section>
    );
  const twin = twinOf(variant);
  const [view, twinView] = await cached(`analyst-pair:${variant}`, 30_000, () =>
    loadAnalystPair(repo, variant),
  );
  const s = view.score;

  const pins = [
    ...(s?.madeBrier != null
      ? [
          {
            label: `${analystLabel(view.analyst)}${view.memory ? " · memory" : " · no memory"}`,
            value: s.madeBrier,
            strong: true,
          },
        ]
      : []),
    ...(twinView.score?.madeBrier != null
      ? [
          {
            label: `twin${twinView.memory ? " · memory" : " · no memory"}`,
            value: twinView.score.madeBrier,
          },
        ]
      : []),
  ];

  return (
    <section className="py-8">
      <div className="text-xs text-ink-3">
        <Link href="/analysts" className="hover:text-brand">
          Analysts
        </Link>{" "}
        / {analystLabel(view.analyst)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <AnalystIcon analyst={view.analyst} />
        <h1 className="text-3xl font-bold tracking-tight">{analystLabel(view.analyst)}</h1>
        <MemoryChip memory={view.memory} />
        <Link
          href={`/analysts/${encodeURIComponent(twin)}`}
          className="ml-auto text-sm font-semibold text-brand hover:underline"
        >
          See its twin ({twinView.memory ? "memory" : "no memory"})
        </Link>
      </div>
      <p className="mt-2 max-w-3xl text-ink-2">{ANALYST_ABOUT[view.analyst]}</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Brier (lower is better)" value={fmtBrier(s?.brier ?? null)} />
        <Stat
          label="Skill vs base rate"
          value={s?.bss == null ? "—" : `${s.bss >= 0 ? "+" : ""}${(s.bss * 100).toFixed(1)}%`}
          tone={s?.bss == null ? undefined : s.bss >= 0 ? "up" : "down"}
        />
        <Stat label="Beats its monkeys" value={fmtPercentile(s?.monkeyPercentile ?? null)} />
        <Stat label="Calls made" value={(s?.calls ?? 0).toLocaleString("en-US")} />
        <Stat label="Missed calls" value={String(s?.missed ?? 0)} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded-2xl border border-line p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <IconFlask className="size-4 text-brand" aria-hidden /> Against its own 1,000 monkeys
          </div>
          {view.histogram.some((c) => c > 0) ? (
            <Galton counts={view.histogram} range={view.range} pins={pins} />
          ) : (
            <Empty title="No monkeys yet" />
          )}
          <p className="mt-2 text-xs text-ink-3">
            Each monkey shuffles this analyst&apos;s own probabilities across the hour&apos;s
            tokens: same confidence, no information.
          </p>
        </div>
        <div className="rounded-2xl border border-line p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <IconNotes className="size-4 text-brand" aria-hidden />{" "}
            {view.memory ? "Lessons it keeps" : "Lessons"}
          </div>
          {!view.memory ? (
            <p className="text-sm text-ink-2">
              This is the memory-off twin. It never sees lessons, so its calls show what the analyst
              does without them.
            </p>
          ) : view.lessons.length === 0 ? (
            <p className="text-sm text-ink-2">
              No lessons yet. The analyst writes at most one after each settled hour.
            </p>
          ) : (
            <ul className="space-y-3">
              {view.lessons.map((l) => (
                <li
                  key={`${l.sourceT}-${l.text}`}
                  className="border-l-2 border-brand-line pl-3 text-sm"
                >
                  {l.text}
                  <div className="mt-0.5 text-xs text-ink-3">
                    from{" "}
                    <Link href={`/hours/${l.sourceT}`} className="hover:text-brand">
                      hour {utcDateHour(l.sourceT)}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <h2 className="mt-10 mb-3 text-xl font-bold tracking-tight">Recent calls</h2>
      {view.recentCalls.length > 0 ? (
        <CallsTable calls={view.recentCalls} tokens={view.tokens} showVariant={false} />
      ) : (
        <Empty title="No revealed calls yet">Calls appear here after their hour settles.</Empty>
      )}
    </section>
  );
}
