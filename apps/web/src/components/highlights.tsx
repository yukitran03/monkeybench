import { Card } from "@heroui/react";
import { Brain, ChevronRight, ExternalLink, Lock, ShieldCheck, Target } from "lucide-react";
import Link from "next/link";
import type { HomeView } from "@/lib/data";
import { analystLabel, explorerTx, fmtPercentile, shortHash, utcHour } from "@/lib/format";
import { parseVariant, type Variant } from "@monkeybench/core";
import { Countdown } from "./countdown";
import { PeriodBadge } from "./period-badge";

function CardTitle({
  icon,
  title,
  href,
  more,
}: {
  icon: React.ReactNode;
  title: string;
  href: string;
  more: string;
}) {
  return (
    <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
      <span className="text-brand">{icon}</span>
      {title}
      <Link
        href={href}
        className="ml-auto inline-flex items-center gap-0.5 text-xs font-semibold text-brand"
      >
        {more}
        <ChevronRight className="size-3" aria-hidden />
      </Link>
    </div>
  );
}

/** Memory effect, who beats the monkeys, and the hour that is sealed right now. */
export function Highlights({ home }: { home: HomeView }) {
  const pooled = home.scoreboard?.pooled;
  const ci = pooled?.ci ?? null;
  const top = [...(home.scoreboard?.variants ?? [])]
    .filter((v) => v.monkeyPercentile !== null)
    .sort((a, b) => (b.monkeyPercentile ?? 0) - (a.monkeyPercentile ?? 0))
    .slice(0, 4);

  // Position of the interval and point on a fixed axis around zero.
  const span = ci
    ? Math.max(Math.abs(ci.lo), Math.abs(ci.hi), Math.abs(pooled?.deltaBrier ?? 0)) * 1.3 || 0.01
    : 0.01;
  const at = (v: number) => `${(50 + (v / span) * 45).toFixed(1)}%`;

  return (
    <div className="grid gap-4 md:grid-cols-[1.15fr_1fr_1fr]">
      <Card className="lift enter p-4 shadow-none" style={{ ["--wait" as string]: "0ms" }}>
        <CardTitle
          icon={<Brain className="size-4" />}
          title="Does memory help?"
          href="/method#headline"
          more="Method"
        />
        {home.period && home.period.kind !== "official" ? (
          <div className="-mt-1 mb-2">
            <PeriodBadge kind={home.period.kind} />
          </div>
        ) : null}
        {pooled?.deltaBrier != null && ci ? (
          <>
            <div className="flex items-baseline gap-3">
              <span
                className={`font-mono text-3xl font-semibold ${pooled.deltaBrier <= 0 ? "text-up" : "text-down"}`}
              >
                {pooled.deltaBrier >= 0 ? "+" : ""}
                {pooled.deltaBrier.toFixed(3)}
              </span>
              <span className="text-xs text-ink-3">
                pooled ΔBrier · {pooled.pairs.toLocaleString("en-US")} pairs · {pooled.batches}{" "}
                hours
              </span>
            </div>
            <div className="relative mt-3 h-10">
              <div className="absolute inset-x-0 top-4 h-0.5 bg-line" />
              <div className="absolute top-1.5 h-6 w-0.5 bg-ink-3" style={{ left: at(0) }} />
              <div
                className="absolute top-2.5 h-3 rounded-full border border-brand-line bg-brand-soft"
                style={{ left: at(ci.lo), width: `calc(${at(ci.hi)} - ${at(ci.lo)})` }}
              />
              <div
                className="absolute top-2 size-4 -translate-x-2 rounded-full border-[3px] border-background bg-brand ring-1 ring-brand"
                style={{ left: at(pooled.deltaBrier) }}
              />
              <span
                className="absolute top-7 -translate-x-1/2 text-[11px] text-ink-3"
                style={{ left: at(ci.lo) }}
              >
                {ci.lo.toFixed(3)}
              </span>
              <span
                className="absolute top-7 -translate-x-1/2 text-[11px] text-ink-3"
                style={{ left: at(ci.hi) }}
              >
                {ci.hi.toFixed(3)}
              </span>
            </div>
            <p className="mt-3 text-xs text-ink-2">
              {ci.hi < 0
                ? "The 95% interval is below 0: memory variants are better calibrated than their twins so far."
                : ci.lo > 0
                  ? "The 95% interval is above 0: memory is making the calls worse so far."
                  : "The 95% interval still includes 0: no effect can be claimed yet."}
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-2">
            The headline appears after the first settled official hour.
          </p>
        )}
      </Card>

      <Card className="lift enter p-4 shadow-none" style={{ ["--wait" as string]: "70ms" }}>
        <CardTitle
          icon={<Target className="size-4" />}
          title="Beating the monkeys"
          href="/analysts"
          more="All"
        />
        {top.length > 0 ? (
          <ul className="space-y-2.5">
            {top.map((v) => {
              const { analyst, memory } = parseVariant(v.variant as Variant);
              return (
                <li key={v.variant} className="flex items-center justify-between text-sm">
                  <Link
                    href={`/analysts/${encodeURIComponent(v.variant)}`}
                    className="font-semibold hover:text-brand"
                  >
                    {analystLabel(analyst)}{" "}
                    <span className="font-normal text-ink-3">
                      {memory ? "· memory" : "· no memory"}
                    </span>
                  </Link>
                  <b>{fmtPercentile(v.monkeyPercentile)}</b>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-ink-2">Percentiles appear once an hour has settled.</p>
        )}
      </Card>

      <Card className="lift enter p-4 shadow-none" style={{ ["--wait" as string]: "140ms" }}>
        <CardTitle
          icon={<Lock className="size-4" />}
          title="Sealed right now"
          href="/verify"
          more="Verify"
        />
        {home.nextSealed ? (
          <>
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand">
                <ShieldCheck className="size-6" aria-hidden />
              </span>
              <div>
                <div className="font-semibold">
                  <Link href={`/hours/${home.nextSealed.t}`} className="hover:text-brand">
                    Hour {utcHour(home.nextSealed.t)}
                  </Link>{" "}
                  · {home.nextSealed.callCount} calls
                </div>
                <div className="font-mono text-xs text-ink-2">
                  batch {shortHash(home.nextSealed.batchHash)}
                </div>
              </div>
            </div>
            <div className="mt-3 text-xs text-ink-3">Reveals at settlement in</div>
            <Countdown
              targetSec={home.nextSealed.t + 65 * 60}
              className="font-mono text-2xl font-semibold"
            />
            {home.nextSealed.memoSig ? (
              <a
                href={explorerTx(home.nextSealed.memoSig)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex items-center gap-1.5 text-xs text-ink-2 hover:text-brand"
              >
                <img src="/brand/solana.png" alt="" className="size-4" />
                Memo {shortHash(home.nextSealed.memoSig)} on Solana
                <ExternalLink className="size-3" aria-hidden />
              </a>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-ink-2">No hour is sealed and waiting right now.</p>
        )}
      </Card>
    </div>
  );
}
