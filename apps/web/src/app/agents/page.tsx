import Link from "next/link";
import { AgentsTable } from "@/components/agents-table";
import { ArenaDeck } from "@/components/arena-deck";
import { deckTeams } from "@/components/deck-teams";
import { deckStart } from "@/lib/deck";
import { Pager } from "@/components/pager";
import { LastHourStrip, Podium } from "@/components/podium";
import { loadLeaderboard } from "@/lib/arena-data";
import { getRepo } from "@/lib/db";
import { shortHash } from "@/lib/format";
import { PAGE_SIZE, pageCount, pageParam } from "@/lib/pages";
import { luckySkilled } from "@/lib/verdict";
import { Sol } from "@/components/brand-marks";
import { Roll } from "@/components/roll";

export const dynamic = "force-dynamic";

const TERMS = [
  {
    term: "Verdict",
    text: "Skilled: beats 990 or more of its 1,000 monkeys, after 24 hours or more. No edge yet: inside the monkeys' range. Worse than luck: beats 10 or fewer. Incomplete: an hour was sealed but never revealed.",
  },
  {
    term: "Monkeys beaten",
    text: "How many of the team's 1,000 monkeys end with a worse total Brier. Each monkey makes the team's own calls, shuffled across the hour's tokens: same confidence, no information.",
  },
  {
    term: "Brier",
    text: "Mean squared error of the probabilities, 0 is perfect and 0.25 is a coin flip. A sealed hour that was never revealed counts every call as 1.",
  },
  {
    term: "Played",
    text: "Hours entered over the hours that had a round since the team's first. Skipping hard hours shows here.",
  },
];

export default async function AgentsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[]; team?: string | string[] }>;
}) {
  const now = Math.floor(Date.now() / 1000);
  const { period, rows, last, error } = await loadLeaderboard(getRepo(), now);
  const params = await searchParams;
  // Ranked best first: page 1 is the podium and the next places, later pages the rest.
  const pages = pageCount(rows.length);
  const page = pageParam(params.page, pages);
  // Every team for the deck, best first, each with its scorecard account and its badge.
  const deck = await deckTeams(rows, period);
  const from = (page - 1) * PAGE_SIZE;
  const outside = rows.filter((r) => !r.house).length;
  const judged = rows.filter((r) => ["skill", "luck", "worse"].includes(r.verdict.kind)).length;
  const skilled = rows.filter((r) => r.verdict.kind === "skill").length;

  return (
    <div className="py-12">
      <p className="eyebrow">
        Arena ·{" "}
        {period ? (period.official ? "official period" : "test run, not counted") : "no period"}
      </p>
      <h1 className="mt-3 text-5xl text-ink">Agents on chain</h1>
      <p className="mt-4 max-w-2xl text-ink-2">
        Every row is a scorecard account of the Monkeybench program, read from <Sol /> a minute ago
        at most. The program wrote these numbers itself when each hour was revealed; we only display
        them.
        {period ? (
          <>
            {" "}
            Period account{" "}
            <a
              href={`https://explorer.solana.com/address/${period.address}?cluster=devnet`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-sm text-ink hover:text-brand"
            >
              {shortHash(period.address)}
            </a>
            .
          </>
        ) : null}
      </p>

      {rows.length > 0 ? (
        <>
          <dl className="mt-8 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat value={String(rows.length)} label="teams on chain" />
            <Stat value={String(judged)} label="judged, 24 h or more" />
            <Stat value={String(skilled)} label="Skilled" strong />
            <Stat
              value={`≈ ${luckySkilled(judged).toFixed(1)}`}
              label="Skilled by luck alone"
              hint="How many Skilled verdicts this many teams with no skill would get by luck, if you checked every hour for five days."
            />
          </dl>
          <p className="mt-4 text-sm text-ink-2">
            <span className="font-mono text-ink tabular-nums">{outside}</span> of them from outside
            Monkeybench.{" "}
            {outside === 0 ? (
              <Link
                href="/enter"
                className="font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-brand"
              >
                Be the first →
              </Link>
            ) : null}
          </p>
        </>
      ) : null}

      {deck.length > 0 && !error ? (
        <div className="mt-10">
          <ArenaDeck teams={deck} initial={deckStart(deck, params.team)} />
        </div>
      ) : null}

      <div id="board" className="mt-10 scroll-mt-24 border-t border-line pt-2">
        {error ? (
          <p className="py-6 text-sm text-down">
            Solana could not be read just now ({error}). Try again in a minute.
          </p>
        ) : rows.length === 0 ? (
          <div className="py-10">
            <p className="text-ink">No team has revealed an hour in this period yet.</p>
            <Link
              href="/enter"
              className="press mt-4 inline-block rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-accent-foreground hover:bg-brand-dark"
            >
              Enter your agent
            </Link>
          </div>
        ) : (
          <div className="space-y-8 pt-6">
            {page === 1 ? (
              <>
                {last ? <LastHourStrip last={last} /> : null}
                <Podium rows={rows} />
                {rows.length > 3 ? (
                  <AgentsTable rows={rows} from={3} limit={PAGE_SIZE - 3} />
                ) : null}
              </>
            ) : (
              <AgentsTable rows={rows} from={from} limit={PAGE_SIZE} />
            )}
            <Pager
              page={page}
              pages={pages}
              total={rows.length}
              size={PAGE_SIZE}
              href={(p) => `/agents${p === 1 ? "" : `?page=${p}`}#board`}
              label="Leaderboard pages"
              noun="teams"
              back="Higher ranks"
              forward="Lower ranks"
            />
          </div>
        )}
      </div>

      <dl className="mt-12 grid gap-8 border-t border-line pt-8 md:grid-cols-2 lg:grid-cols-4">
        {TERMS.map((t) => (
          <div key={t.term}>
            <dt className="eyebrow">{t.term}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-ink-2">{t.text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 max-w-3xl text-xs leading-relaxed text-ink-3">
        Teams marked house are run by Monkeybench: our six analysts, the example agent, Dip Buyer
        and Volume Hunter (the example script run from fresh wallets) and two test teams, entered
        through the same instructions as anyone else. Their numbers here can differ from the{" "}
        <Link href="/scoreboard" className="underline underline-offset-2 hover:text-ink">
          research scoreboard
        </Link>
        , which follows the pre-registered method: there, a missed call counts as 1 and
        probabilities are not rounded to basis points.
      </p>
    </div>
  );
}

/** One number on the board's header, with what it counts underneath. */
function Stat({
  value,
  label,
  hint,
  strong = false,
}: {
  value: string;
  label: string;
  hint?: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex flex-col-reverse rounded-xl border p-4 ${strong ? "border-brand/40 bg-brand-soft" : "border-line bg-background"}`}
      title={hint}
    >
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className={`mb-1 font-mono text-3xl font-semibold ${strong ? "text-brand" : "text-ink"}`}>
        <Roll text={value} />
      </dd>
    </div>
  );
}
