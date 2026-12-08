import { histogram, parseVariant, type Variant } from "@monkeybench/core";
import { ChevronRight, FlaskConical } from "lucide-react";
import { AnalystsTable, type AnalystRow } from "@/components/analysts-table";
import { Attribution } from "@/components/attribution";
import { PeriodBadge } from "@/components/period-badge";
import { Empty } from "@/components/empty";
import { Galton } from "@/components/galton";
import { Highlights } from "@/components/highlights";
import { StatsStrip } from "@/components/stats-strip";
import { StatusChip } from "@/components/status-chip";
import { TokensTable } from "@/components/tokens-table";
import { loadHome, type HomeView } from "@/lib/data";
import { cached, getRepo } from "@/lib/db";
import { analystLabel, utcHour } from "@/lib/format";
import { CG, Sol } from "@/components/brand-marks";

export const dynamic = "force-dynamic";

/** What the page shows without a database, computed per request so the next hour stays right. */
function emptyHome(nowSec: number): HomeView {
  return {
    period: null,
    strip: {
      settledHours: 0,
      sealedCalls: 0,
      missedHours: 0,
      baseRate: null,
      nextT: Math.floor(nowSec / 3600) * 3600 + 3600,
      workerLive: false,
    },
    scoreboard: null,
    series: {},
    ledger: [],
    latestHour: null,
    nextSealed: null,
  };
}

export default async function ScoreboardPage() {
  const repo = getRepo();
  const nowSec = Math.floor(Date.now() / 1000);
  const home = repo
    ? await cached("home", 30_000, () => loadHome(repo, nowSec))
    : emptyHome(nowSec);

  const rows: AnalystRow[] = [...(home.scoreboard?.variants ?? [])]
    .sort((a, b) => (a.brier ?? 1) - (b.brier ?? 1))
    .map((v) => ({
      variant: v.variant,
      ...parseVariant(v.variant as Variant),
      brier: v.brier,
      bss: v.bss,
      percentile: v.monkeyPercentile,
      calls: v.calls,
      missed: v.missed,
      series: home.series[v.variant] ?? [],
    }));

  const leader = rows.find((r) => r.percentile !== null);
  const monkeys = leader ? (home.scoreboard?.monkeys[leader.variant] ?? []) : [];
  // The pin is the Brier of the calls made: the number the percentile compares with the monkeys.
  const leaderBrier = leader
    ? (home.scoreboard?.variants.find((v) => v.variant === leader.variant)?.madeBrier ?? null)
    : null;
  const values = leaderBrier !== null ? [...monkeys, leaderBrier] : monkeys;
  const range = { min: Math.min(...values), max: Math.max(...values) };

  return (
    <>
      <StatsStrip strip={home.strip} period={home.period} />
      <section className="pt-6">
        <div className="flex items-center gap-1.5 text-xs text-ink-3">
          Benchmarks <ChevronRight className="size-3" aria-hidden /> Solana long tail
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Can AI beat 1,000 monkeys?</h1>
        <p className="mt-2 max-w-3xl text-ink-2">
          Every hour, three AI analysts make probability calls on long-tail Solana tokens. Each call
          is sealed on <Sol /> before the hour starts and scored from <CG /> candles after it,
          against the same analyst without memory and against 1,000 monkeys that shuffle its calls.
        </p>
      </section>

      <section className="mt-6">
        <Highlights home={home} />
      </section>

      <section className="mt-10">
        <div className="mb-3 flex flex-wrap items-baseline gap-3">
          <h2 className="text-xl font-bold tracking-tight">Analysts vs 1,000 monkeys</h2>
          <PeriodBadge kind={home.period?.kind} />
          <span className="text-xs text-ink-3">
            Lower Brier is better · skill is against the base rate · the percentile is the share of
            monkeys each analyst beats
          </span>
        </div>
        {rows.length > 0 ? (
          <AnalystsTable rows={rows} />
        ) : (
          <Empty title="No settled hours yet">
            Scores appear here after the first official hour settles, 65 minutes after it starts.
          </Empty>
        )}
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold tracking-tight">This hour&apos;s tokens</h2>
            {home.latestHour ? (
              <span className="inline-flex items-center gap-2 text-xs text-ink-2">
                Hour {utcHour(home.latestHour.t)} <StatusChip status={home.latestHour.status} />
              </span>
            ) : null}
          </div>
          {home.latestHour && home.latestHour.tokens.length > 0 ? (
            <TokensTable tokens={home.latestHour.tokens} />
          ) : (
            <Empty title="No hour picked yet">
              The worker picks up to 10 long-tail tokens 15 minutes before each hour.
            </Empty>
          )}
          <Attribution className="mt-3" />
        </div>
        <div className="self-start rounded-2xl border border-line p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <FlaskConical className="size-4 text-brand" aria-hidden />
            Where the leader lands
            {leader ? (
              <span className="ml-auto text-xs font-normal text-ink-3">
                {analystLabel(leader.analyst)} · {leader.memory ? "memory" : "no memory"}
              </span>
            ) : null}
          </div>
          {leader && monkeys.length > 0 ? (
            <Galton
              counts={histogram(monkeys, 40, range.min, range.max)}
              range={range}
              pins={[
                {
                  label: `${analystLabel(leader.analyst)}${leader.memory ? " · memory" : ""}`,
                  value: leaderBrier ?? range.min,
                  strong: true,
                },
              ]}
            />
          ) : (
            <Empty title="No monkeys yet" />
          )}
          <p className="mt-2 text-xs text-ink-3">
            Each dot is one monkey: the same calls shuffled across the hour&apos;s tokens. Left of
            the crowd means better than chance.
          </p>
        </div>
      </section>
    </>
  );
}
