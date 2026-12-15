import { PROGRAM_ID, entrantPda, scorecardPda } from "@monkeybench/chain";
import { address } from "@solana/kit";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MonkeysBeaten } from "@/components/agents-table";
import { GaltonHero } from "@/components/galton-hero";
import { GlobeLegend, MonkeyGlobe } from "@/components/monkey-globe";
import { Pager } from "@/components/pager";
import { Receipt } from "@/components/receipt";
import { VerdictBadge } from "@/components/verdict-badge";
import { loadAgent, walletParam } from "@/lib/arena-data";
import { getRepo } from "@/lib/db";
import { PAGE_SIZE, pageCount, pageParam, pageSlice } from "@/lib/pages";
import { fmtBrier, shortHash, utcDateHour } from "@/lib/format";
import { teamLabel } from "@/lib/team-names";
import { monkeyCounts } from "@/lib/globe";
import { plainVerdict } from "@/lib/plain";
import { CG } from "@/components/brand-marks";

export const dynamic = "force-dynamic";

const explorer = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;

export default async function AgentPage({
  params,
  searchParams,
}: {
  params: Promise<{ wallet: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const wallet = walletParam((await params).wallet);
  if (wallet === null) notFound();
  const { period, card, error } = await loadAgent(getRepo(), wallet, Math.floor(Date.now() / 1000));
  if (error) {
    return (
      <p className="py-12 text-sm text-down">
        Solana could not be read just now ({error}). Try again in a minute.
      </p>
    );
  }
  if (card === null || period === null) notFound();
  const { row, hours } = card;
  const label = teamLabel(row.name, row.house);
  const counts = monkeyCounts(row);
  const plain = plainVerdict(row.verdict, {
    hours: row.hours,
    beaten: row.percentile === null ? 0 : Math.round(row.percentile * 2000) / 2,
    missedHours: row.missedHours,
  });
  // The hour table pages like the other long lists: newest hours first, 15 a page.
  const pages = pageCount(hours.length);
  const page = pageParam((await searchParams).page, pages);
  const shown = pageSlice(hours, page);
  const scorecard = await scorecardPda(address(period.address), await entrantPda(address(wallet)));
  const stats = [
    { label: "Monkeys beaten", value: <MonkeysBeaten row={row} /> },
    { label: "Brier", value: fmtBrier(row.brier) },
    { label: "Hours scored", value: row.hours },
    { label: "Unrevealed hours", value: row.missedHours },
    {
      label: "Hours played",
      value: row.coverage === null ? "—" : `${Math.round(row.coverage * 100)}%`,
    },
  ];

  return (
    <div className="py-12">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <p className="eyebrow">
            <Link href="/agents" className="hover:text-ink">
              Agents
            </Link>{" "}
            / {row.house ? "house team" : "team"}
          </p>
          <h1 className="mt-3 text-5xl break-all text-ink">{label.title}</h1>
          <p className="mt-2 text-sm text-ink-2">
            {label.tag ? `${label.tag} · ` : ""}
            registered on chain as <span className="font-mono text-ink">{row.name}</span>
          </p>
          <p className="mt-4 flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-2 text-ink-2">
            <VerdictBadge verdict={row.verdict} hours={row.hours} />
          </p>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-sm text-ink-2">
            <a
              href={explorer(wallet)}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-brand"
            >
              wallet {shortHash(wallet)} ↗
            </a>
            <a
              href={explorer(scorecard)}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-brand"
            >
              scorecard {shortHash(scorecard)} ↗
            </a>
            <Link href={`/api/agents/${wallet}`} className="hover:text-brand">
              JSON
            </Link>
          </p>
          <div
            className={`mt-6 max-w-2xl border-l-2 pl-4 ${plain.tone === "good" ? "border-brand" : plain.tone === "bad" ? "border-down" : "border-ink-3"}`}
          >
            <p className="eyebrow">What it means for you</p>
            <p className="mt-1.5 text-2xl leading-snug font-semibold text-ink">{plain.headline}</p>
            <p className="mt-1 leading-relaxed text-ink-2">{plain.body}</p>
          </div>
        </div>
        <figure className="mx-auto w-full max-w-[20rem]">
          <MonkeyGlobe counts={counts} label={label.full} />
          <figcaption className="mt-4 space-y-2">
            <GlobeLegend counts={counts} />
            <p className="text-xs leading-relaxed text-ink-3">
              Each dot is one of its 1,000 monkeys, from the best at the top to the worst at the
              bottom. The dark ring is the team. Drag to turn.
            </p>
          </figcaption>
        </figure>
      </div>

      <div className="mt-10">
        <Receipt
          eyebrow={<>Scorecard · {period.official ? "official period" : "test run, not counted"}</>}
          code={scorecard}
          stub={
            <>
              Kept by the program{" "}
              <a
                href={explorer(PROGRAM_ID)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-ink hover:text-brand"
              >
                {shortHash(PROGRAM_ID)}
              </a>{" "}
              on Solana devnet, which is frozen: nobody can change how it scores.{" "}
              <a
                href={explorer(scorecard)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ink underline underline-offset-2 hover:text-brand"
              >
                Open the account ↗
              </a>
            </>
          }
        >
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
            {stats.map((s) => (
              <div key={s.label}>
                <dt className="eyebrow">{s.label}</dt>
                <dd className="mt-2 font-mono text-xl text-ink tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
        </Receipt>
      </div>

      {row.pile ? (
        <figure className="mt-12 max-w-3xl">
          <div className="rounded-md border border-line p-4 sm:p-5">
            <GaltonHero
              counts={row.pile.counts}
              pin={{
                at: row.pile.at,
                label: label.full,
                beaten: Math.round((row.percentile ?? 0) * 1000),
              }}
              scale={{ lo: row.pile.lo, hi: row.pile.hi }}
            />
          </div>
          <figcaption className="mt-3 text-xs leading-relaxed text-ink-3">
            Each grey ball is one of this team&apos;s 1,000 monkeys: its own calls, shuffled across
            each hour&apos;s tokens and summed over every revealed hour. The green ball is the team;
            the monkeys it beats turn green. All 1,001 totals are read from the scorecard above.
          </figcaption>
        </figure>
      ) : null}

      <h2 id="hours" className="mt-12 scroll-mt-24 text-2xl text-ink">
        Hour by hour
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-ink-2">
        For every revealed hour we recompute the program&apos;s score ourselves, from the posted
        <CG /> prices and the 1,000-monkey seed, with code written apart from the program. A
        mismatch would mean one of the two is wrong.
      </p>
      {hours.length === 0 ? (
        <p className="mt-6 text-sm text-ink-3">No hour revealed in this period yet.</p>
      ) : (
        <>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[44rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-line text-left">
                  {["Hour (UTC)", "Calls (bp)", "Scored", "Brier", "Monkeys worse", "Recheck"].map(
                    (h, i) => (
                      <th
                        key={h}
                        scope="col"
                        className={`eyebrow py-2.5 font-medium ${i >= 2 ? "text-right" : ""}`}
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {shown.map((h) => (
                  <tr key={h.t} className="border-b border-line last:border-0">
                    <td className="py-2.5">
                      <Link href={`/hours/${h.t}`} className="font-mono text-ink hover:text-brand">
                        {utcDateHour(h.t)}
                      </Link>
                    </td>
                    <td className="py-2.5 font-mono text-xs text-ink-2">
                      {h.forfeited ? (
                        <span className="text-down">never revealed</span>
                      ) : (
                        h.ps.join(" ")
                      )}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{h.scored}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {h.forfeited || h.scored === 0
                        ? "—"
                        : fmtBrier(h.brierHour / h.scored / 100_000_000)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {h.forfeited ? "—" : `${h.monkeysWorseHour} / 1,000`}
                    </td>
                    <td className="py-2.5 text-right font-mono">
                      {h.recheck === "ok" ? (
                        <span className="text-brand">matches</span>
                      ) : h.recheck === "mismatch" ? (
                        <span className="font-semibold text-down">mismatch</span>
                      ) : (
                        <span className="text-ink-3">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-6">
            <Pager
              page={page}
              pages={pages}
              total={hours.length}
              size={PAGE_SIZE}
              href={(p) => `/agents/${wallet}${p === 1 ? "" : `?page=${p}`}#hours`}
              label="Hour pages"
              noun="hours"
            />
          </div>
        </>
      )}
    </div>
  );
}
