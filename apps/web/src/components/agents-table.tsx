import Link from "next/link";
import type { AgentRow } from "@/lib/arena";
import { fmtBrier, shortHash } from "@/lib/format";
import { teamLabel } from "@/lib/team-names";
import { TONE, VerdictBadge } from "./verdict-badge";

/** "873 / 1,000" with a thin bar: how many of the team's 1,000 monkeys it beats. */
export function MonkeysBeaten({ row }: { row: AgentRow }) {
  if (row.percentile === null) return <span className="text-ink-3">—</span>;
  const share = row.percentile;
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative h-1.5 w-20 overflow-hidden rounded-sm bg-line" aria-hidden>
        <span
          className={`absolute inset-y-0 left-0 ${TONE[row.verdict.kind].bar}`}
          style={{ width: `${share * 100}%` }}
        />
      </span>
      <span className="font-mono tabular-nums">
        {Math.round(share * 1000).toLocaleString("en-US")}
        <span className="text-ink-3"> / 1,000</span>
      </span>
    </span>
  );
}

const HEADS: [string, string | undefined][] = [
  ["#", undefined],
  ["Team", undefined],
  ["Verdict", "Skilled from 990 of 1,000 monkeys beaten, after at least 24 revealed hours"],
  [
    "Monkeys beaten",
    "Of the team's 1,000 monkeys: its own calls, shuffled across the hour's tokens",
  ],
  ["Brier", "Mean squared error of the probabilities: 0 is perfect, 0.25 a coin flip"],
  ["Hours", "Hours revealed and scored"],
  ["Unrevealed", "Sealed hours never revealed; each call counts as Brier 1"],
  ["Played", "Hours entered over the hours that had a round since the team's first"],
];

/** The on-chain leaderboard: rank, team, verdict, monkeys beaten, Brier, hours, unrevealed, played. */
export function AgentsTable({
  rows,
  limit,
  from = 0,
}: {
  rows: AgentRow[];
  limit?: number;
  /** Rows before this one are shown elsewhere (the podium); numbering continues after them. */
  from?: number;
}) {
  const shown = rows.slice(from, limit ? from + limit : undefined);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[52rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left">
            {HEADS.map(([h, tip], i) => (
              <th
                key={h}
                scope="col"
                title={tip}
                className={`eyebrow py-2.5 font-medium ${i >= 4 ? "text-right" : ""} ${i === 0 ? "w-10" : ""}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr key={row.entrant} className="border-b border-line last:border-0 hover:bg-wash">
              <td className="py-3 font-mono text-ink-3 tabular-nums">{from + i + 1}</td>
              <td className="py-3">
                <TeamName row={row} />
                <span className="ml-2 font-mono text-xs text-ink-3">{shortHash(row.wallet)}</span>
                {row.house ? (
                  <span className="ml-2 rounded-sm border border-line px-1.5 py-px font-mono text-[10px] tracking-wider text-ink-3 uppercase">
                    house
                  </span>
                ) : null}
              </td>
              <td className="py-3">
                <VerdictBadge verdict={row.verdict} hours={row.hours} />
              </td>
              <td className="py-3">
                <MonkeysBeaten row={row} />
              </td>
              <td className="py-3 text-right font-mono tabular-nums">{fmtBrier(row.brier)}</td>
              <td className="py-3 text-right font-mono tabular-nums">{row.hours}</td>
              <td className="py-3 text-right font-mono tabular-nums">
                {row.missedHours > 0 ? (
                  <span className="text-down">{row.missedHours}</span>
                ) : (
                  <span className="text-ink-3">0</span>
                )}
              </td>
              <td className="py-3 text-right font-mono tabular-nums text-ink-2">
                {row.coverage === null ? "—" : `${Math.round(row.coverage * 100)}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A team's plain name, linked to its page, with what kind of team it is. */
function TeamName({ row }: { row: AgentRow }) {
  const label = teamLabel(row.name, row.house);
  return (
    <>
      <Link href={`/agents/${row.wallet}`} className="font-semibold text-ink hover:text-brand">
        {label.title}
      </Link>
      {label.tag ? <span className="ml-2 text-xs text-ink-2">{label.tag}</span> : null}
    </>
  );
}
