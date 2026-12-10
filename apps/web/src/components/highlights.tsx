import { Card } from "@heroui/react";
import { IconChevron, IconExternal, IconMemory, IconStamp, IconTarget } from "@/components/icons";
import Link from "next/link";
import type { HomeView } from "@/lib/data";
import { analystLabel, explorerTx, fmtPercentile, shortHash, utcHour } from "@/lib/format";
import { parseVariant, type Variant } from "@monkeybench/core";
import { Countdown } from "./countdown";
import { SolanaMark } from "./brand-marks";
import { HashMark } from "./hash-mark";
import { PeriodBadge } from "./period-badge";
import { ciAxis, memoryReading, signed } from "@/lib/memory";

const READING = {
  identical:
    "So far every pair of twins has made the same calls, so there is no gap to measure yet.",
  helps: "The whole interval is below 0: notes on past mistakes are helping so far.",
  hurts: "The whole interval is above 0: memory is making the calls worse so far.",
  unclear: "The 95% interval still includes 0: no effect can be claimed yet.",
} as const;

/** The memory headline: the pooled gap between twins, on an axis centred on no effect. */
function MemoryResult({
  delta,
  lo,
  hi,
  pairs,
  hours,
}: {
  delta: number;
  lo: number;
  hi: number;
  pairs: number;
  hours: number;
}) {
  const reading = memoryReading(delta, lo, hi);
  const axis = ciAxis(delta, lo, hi);
  const pct = (v: number) => `${axis.at(v).toFixed(1)}%`;
  return (
    <>
      <div className="flex items-end gap-3">
        <span
          className={`font-mono text-3xl leading-none font-semibold tabular-nums ${
            reading === "helps" ? "text-up" : reading === "hurts" ? "text-down" : "text-ink"
          }`}
        >
          {signed(delta)}
        </span>
        <span className="text-xs leading-snug text-ink-3">
          ΔBrier, memory minus none
          <br />
          <span className="font-mono tabular-nums">
            {pairs.toLocaleString("en-US")} pairs · {hours} hours
          </span>
        </span>
      </div>
      {reading === "identical" ? null : (
        <figure className="mt-5">
          <div className="relative h-6" aria-hidden>
            <div className="absolute inset-x-0 top-1/2 h-px bg-line" />
            <div className="absolute inset-y-0 w-px bg-ink-3" style={{ left: pct(0) }} />
            <div
              className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-brand-soft ring-1 ring-brand-line"
              style={{ left: pct(lo), width: `calc(${pct(hi)} - ${pct(lo)})` }}
            />
            <div
              className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-brand ring-1 ring-brand"
              style={{ left: pct(delta) }}
            />
          </div>
          <div className="relative mt-1 h-4 font-mono text-[10px] text-ink-3" aria-hidden>
            <span className="absolute left-0">← memory helps</span>
            <span className="absolute -translate-x-1/2" style={{ left: pct(0) }}>
              0
            </span>
            <span className="absolute right-0">hurts →</span>
          </div>
          <figcaption className="mt-2 font-mono text-[11px] text-ink-2 tabular-nums">
            95% interval {signed(lo)} to {signed(hi)}
          </figcaption>
        </figure>
      )}
      <p className="mt-3 text-xs text-ink-2">{READING[reading]}</p>
    </>
  );
}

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
        <IconChevron className="size-3" aria-hidden />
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

  return (
    <div className="grid gap-4 md:grid-cols-[1.15fr_1fr_1fr]">
      <Card className="lift enter p-4 shadow-none" style={{ ["--wait" as string]: "0ms" }}>
        <CardTitle
          icon={<IconMemory className="size-4" />}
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
          <MemoryResult
            delta={pooled.deltaBrier}
            lo={ci.lo}
            hi={ci.hi}
            pairs={pooled.pairs}
            hours={pooled.batches}
          />
        ) : (
          <p className="text-sm text-ink-2">
            The headline appears after the first settled official hour.
          </p>
        )}
      </Card>

      <Card className="lift enter p-4 shadow-none" style={{ ["--wait" as string]: "70ms" }}>
        <CardTitle
          icon={<IconTarget className="size-4" />}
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
          icon={<IconStamp className="size-4" />}
          title="Sealed right now"
          href="/verify"
          more="Verify"
        />
        {home.nextSealed ? (
          <>
            <div className="flex items-center gap-3">
              {home.nextSealed.batchHash ? <HashMark hash={home.nextSealed.batchHash} /> : null}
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
                <SolanaMark className="h-3.5" />
                Memo {shortHash(home.nextSealed.memoSig)} on Solana
                <IconExternal className="size-3" aria-hidden />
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
