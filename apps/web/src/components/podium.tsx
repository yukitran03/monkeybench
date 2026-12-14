import Link from "next/link";
import type { AgentRow, LastHour } from "@/lib/arena";
import { fmtBrier, utcHour } from "@/lib/format";
import { labelFor, teamLabel } from "@/lib/team-names";
import { Roll } from "./roll";
import { TONE, VerdictBadge } from "./verdict-badge";

/** "Beats 873 / 1000": the share of the team's 1,000 monkeys it beats, in a tinted pill. */
export function BeatsPill({
  beats,
  tone,
  size = "lg",
}: {
  beats: number | null;
  /** Classes from the verdict: green only for a skilled team, red only for a team worse than luck. */
  tone: string;
  size?: "lg" | "sm";
}) {
  return (
    <span
      className={`inline-flex flex-col items-center rounded-[10px] ${tone} ${size === "lg" ? "min-w-[5.5rem] px-3 py-2" : "min-w-[3.75rem] px-2 py-1"}`}
    >
      <span className="font-mono text-[10px] font-semibold tracking-[0.12em] uppercase">beats</span>
      <span
        className={`font-mono leading-none font-semibold ${size === "lg" ? "mt-1 text-2xl" : "mt-0.5 text-base"}`}
      >
        {beats === null ? "—" : <Roll text={String(beats)} />}
      </span>
      <span className="mt-0.5 font-mono text-[10px] opacity-70">of 1,000</span>
    </span>
  );
}

const PLACES = ["1st", "2nd", "3rd"];
const CORNERS = ["tl", "tr", "bl", "br"] as const;

/** The top three teams as cards that lift on hover; the rest of the table follows below. */
export function Podium({ rows }: { rows: AgentRow[] }) {
  return (
    <ol className="grid gap-4 md:grid-cols-3">
      {rows.slice(0, 3).map((row, i) => (
        <li key={row.entrant} className="enter" style={{ ["--wait" as string]: `${i * 70}ms` }}>
          <Link
            href={`/agents/${row.wallet}`}
            className="lift relative flex items-center gap-4 rounded-xl bg-background p-4 pt-5"
          >
            {CORNERS.map((c) => (
              <span key={c} aria-hidden className="specimen-corner" data-c={c} />
            ))}
            <span
              aria-hidden
              className={`specimen-tag absolute -top-2.5 right-5 rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.12em] uppercase ${TONE[row.verdict.kind].pill}`}
            >
              No.{i + 1} · {row.hours}h on chain
            </span>
            <BeatsPill
              beats={row.percentile === null ? null : Math.round(row.percentile * 1000)}
              tone={TONE[row.verdict.kind].pill}
            />
            <span className="min-w-0 flex-1">
              <span className="eyebrow">
                {PLACES[i]}
                {row.house ? " · house" : ""}
              </span>
              <span className="mt-1 block truncate text-lg font-semibold text-ink">
                {teamLabel(row.name, row.house).full}
              </span>
              <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <VerdictBadge verdict={row.verdict} hours={row.hours} />
                <span className="font-mono text-xs text-ink-3">Brier {fmtBrier(row.brier)}</span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** Every team's result in the newest revealed hour, as a row of small chips. */
export function LastHourStrip({ last }: { last: LastHour }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="eyebrow mr-1">Last hour · {utcHour(last.t)} UTC</span>
      {last.results.map((r, i) => (
        <Link
          key={r.wallet}
          href={`/agents/${r.wallet}`}
          className="lift enter inline-flex items-center gap-2 rounded-full bg-background py-1 pr-3 pl-1"
          style={{ ["--wait" as string]: `${i * 40}ms` }}
        >
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-xs font-semibold ${
              r.forfeited
                ? "bg-down/10 text-down"
                : r.monkeysWorse >= 500
                  ? "bg-brand-soft text-brand"
                  : "bg-down/10 text-down"
            }`}
          >
            {r.forfeited ? "missed" : r.monkeysWorse}
          </span>
          <span className="text-xs font-semibold text-ink-2">
            {labelFor(r.name, r.wallet).full}
          </span>
        </Link>
      ))}
    </div>
  );
}
