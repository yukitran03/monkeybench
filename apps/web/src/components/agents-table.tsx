import Link from "next/link";
import type { AgentRow } from "@/lib/arena";
import { fmtBrier, shortHash } from "@/lib/format";

/** "873 / 1,000" with a thin bar: how many of the team's 1,000 monkeys it beats. */
export function MonkeysBeaten({ row }: { row: AgentRow }) {
  if (row.percentile === null) return <span className="text-ink-3">—</span>;
  const share = row.percentile;
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="relative h-1.5 w-20 overflow-hidden rounded-sm bg-line" aria-hidden>
        <span
          className={`absolute inset-y-0 left-0 ${share >= 0.5 ? "bg-brand" : "bg-down"}`}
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

/** The on-chain leaderboard: rank, team, monkeys beaten, Brier, hours, missed, coverage. */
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
      <table className="w-full min-w-[44rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left">
            {["#", "Team", "Monkeys beaten", "Brier", "Hours", "Missed", "Coverage"].map((h, i) => (
              <th
                key={h}
                scope="col"
                className={`eyebrow py-2.5 font-medium ${i >= 3 ? "text-right" : ""} ${i === 0 ? "w-10" : ""}`}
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
                <Link
                  href={`/agents/${row.wallet}`}
                  className="font-semibold text-ink hover:text-brand"
                >
                  {row.name}
                </Link>
                <span className="ml-2 font-mono text-xs text-ink-3">{shortHash(row.wallet)}</span>
                {row.house ? (
                  <span className="ml-2 rounded-sm border border-line px-1.5 py-px font-mono text-[10px] tracking-wider text-ink-3 uppercase">
                    house
                  </span>
                ) : null}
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
