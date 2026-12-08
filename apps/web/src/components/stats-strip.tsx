import { utcHour } from "@/lib/format";
import { Sol } from "./brand-marks";
import type { HomeView } from "@/lib/data";

/** The thin stats bar at the top of the scoreboard, like a market-wide stats strip. */
export function StatsStrip({
  strip,
  period,
}: {
  strip: HomeView["strip"];
  period: HomeView["period"];
}) {
  const items: [string, string][] = [
    [
      period?.kind === "official"
        ? "Official period"
        : period?.kind === "sample"
          ? "Sample data"
          : "Shakedown",
      period ? `#${period.id}` : "not started",
    ],
    ["Settled hours", strip.settledHours.toLocaleString("en-US")],
    ["Sealed calls", strip.sealedCalls.toLocaleString("en-US")],
    ["Missed hours", String(strip.missedHours)],
    ["Base rate", strip.baseRate === null ? "—" : `${(strip.baseRate * 100).toFixed(1)}%`],
    ["Next hour", utcHour(strip.nextT)],
  ];
  return (
    <div className="border-b border-line text-xs text-ink-2">
      <div className="mx-auto flex h-9 max-w-7xl items-center gap-6 overflow-x-auto whitespace-nowrap px-6">
        {strip.workerLive ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-brand">
            <span className="size-2 rounded-full bg-brand ring-4 ring-brand-soft" />
            Live on <Sol /> devnet
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink-3">
            <span className="size-2 rounded-full bg-ink-3" />
            Worker not running
          </span>
        )}
        {items.map(([label, value]) => (
          <span key={label}>
            {label} <b className="font-semibold text-ink">{value}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
