import Link from "next/link";
import { AgentsTable } from "@/components/agents-table";
import { Pager } from "@/components/pager";
import { LastHourStrip, Podium } from "@/components/podium";
import { loadLeaderboard } from "@/lib/arena-data";
import { getRepo } from "@/lib/db";
import { shortHash } from "@/lib/format";
import { PAGE_SIZE, pageCount, pageParam } from "@/lib/pages";
import { luckySkilled } from "@/lib/verdict";
import { Sol } from "@/components/brand-marks";

export const dynamic = "force-dynamic";

const TERMS = [
  {
    term: "Verdict",
    text: "Skilled: after at least 24 revealed hours, the team beats 990 or more of its 1,000 monkeys, which luck alone does about once in a hundred at any one look, and 5 to 7 times in a hundred if you check every hour for five days. No edge yet: anywhere inside the monkeys' range. Worse than luck: 10 or fewer. Incomplete: a sealed hour was never revealed, so bad hours could be hidden.",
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
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const now = Math.floor(Date.now() / 1000);
  const { period, rows, last, error } = await loadLeaderboard(getRepo(), now);
  // Ranked best first: page 1 is the podium and the next places, later pages the rest.
  const pages = pageCount(rows.length);
  const page = pageParam((await searchParams).page, pages);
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
        <p className="mt-6 text-sm text-ink-2">
          <span className="font-mono text-ink tabular-nums">{rows.length}</span> teams on chain,{" "}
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
          <br />
          <span className="font-mono text-xs text-ink-3 tabular-nums">
            Judged: {judged} · Skilled: {skilled} · Skilled by luck alone over five days, if no team
            had skill: about {luckySkilled(judged).toFixed(1)}
          </span>
        </p>
      ) : null}

      <div id="board" className="mt-6 scroll-mt-24 border-t border-line pt-2">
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
