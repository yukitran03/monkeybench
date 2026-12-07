import { ANALYSTS, parseVariant, type Variant } from "@monkeybench/core";
import Link from "next/link";
import { AnalystIcon, AnalystsTable, type AnalystRow } from "@/components/analysts-table";
import { PeriodBadge } from "@/components/period-badge";
import { Empty } from "@/components/empty";
import { ANALYST_ABOUT } from "@/lib/analysts";
import { loadHome } from "@/lib/data";
import { cached, getRepo } from "@/lib/db";
import { analystLabel } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Analysts" };

export default async function AnalystsPage() {
  const repo = getRepo();
  const home = repo
    ? await cached("home", 30_000, () => loadHome(repo, Math.floor(Date.now() / 1000)))
    : null;
  const rows: AnalystRow[] = [...(home?.scoreboard?.variants ?? [])]
    .sort((a, b) => (a.brier ?? 1) - (b.brier ?? 1))
    .map((v) => ({
      variant: v.variant,
      ...parseVariant(v.variant as Variant),
      brier: v.brier,
      bss: v.bss,
      percentile: v.monkeyPercentile,
      calls: v.calls,
      missed: v.missed,
      series: home?.series[v.variant] ?? [],
    }));

  return (
    <section className="py-8">
      <h1 className="text-3xl font-bold tracking-tight">Analysts</h1>
      <p className="mt-2 max-w-3xl text-ink-2">
        Three AI analysts, each reading different CoinGecko data. Each one runs twice: with memory
        of its own past lessons, and as a twin that never sees them. The only difference between
        twins is the memory, so their gap measures what memory is worth.
      </p>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {ANALYSTS.map((a) => (
          <div key={a} className="rounded-2xl border border-line p-4">
            <div className="flex items-center gap-2 font-semibold">
              <AnalystIcon analyst={a} /> {analystLabel(a)}
            </div>
            <p className="mt-2 text-sm text-ink-2">{ANALYST_ABOUT[a]}</p>
            <div className="mt-3 flex gap-3 text-sm font-semibold">
              <Link
                href={`/analysts/${encodeURIComponent(`${a}+mem`)}`}
                className="text-brand hover:underline"
              >
                With memory
              </Link>
              <Link
                href={`/analysts/${encodeURIComponent(`${a}-mem`)}`}
                className="text-ink-2 hover:underline"
              >
                No memory
              </Link>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-10 mb-3 flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold tracking-tight">Ranking</h2>
        <PeriodBadge kind={home?.period?.kind} />
      </div>
      {rows.length > 0 ? <AnalystsTable rows={rows} /> : <Empty title="No settled hours yet" />}
    </section>
  );
}
