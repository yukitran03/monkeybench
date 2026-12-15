import Link from "next/link";
import { Suspense } from "react";
import { AgentsTable } from "@/components/agents-table";
import { ArenaDeck } from "@/components/arena-deck";
import { deckTeams } from "@/components/deck-teams";
import { GaltonHero, type GaltonHeroProps } from "@/components/galton-hero";
import { Highlights } from "@/components/highlights";
import { EnterTerminal, HourTimeline, Ledger, SectionHead, TwoSources } from "@/components/landing";
import { PeriodBadge } from "@/components/period-badge";
import { LastHourStrip, Podium } from "@/components/podium";
import { MonkeyField } from "@/components/monkey-field";
import { PnlNotProof } from "@/components/pnl-not-proof";
import { StatsBand } from "@/components/stats-band";
import { loadLeaderboard, type ArenaBoard } from "@/lib/arena-data";
import { deckStart } from "@/lib/deck";
import { teamLabel } from "@/lib/team-names";
import { loadBuyers } from "@/lib/buyers";
import { landingHome } from "@/lib/warm-pages";
import { landingStats } from "@/lib/landing-stats";
import { loadPnlPanel } from "@/lib/wallet-pnl";
import { cached, getRepo } from "@/lib/db";
import { CG, Sol } from "@/components/brand-marks";

export const dynamic = "force-dynamic";

/** Until a team has a scored hour: a binomial pile, labelled as an illustration on the board. */
const ILLUSTRATION = [1, 14, 91, 364, 1001, 2002, 3003, 3432, 3003, 2002, 1001, 364, 91, 14, 1];

/**
 * The leading team's 1,000 monkeys and the team, as the program keeps them on its scorecard on
 * Solana: the same numbers the verdict comes from.
 */
function board(arena: ArenaBoard): GaltonHeroProps & { team: string | null } {
  const leader = arena.rows.find((r) => r.pile !== null);
  if (!leader?.pile) return { counts: ILLUSTRATION, pin: null, illustration: true, team: null };
  return {
    counts: leader.pile.counts,
    pin: {
      at: leader.pile.at,
      label: teamLabel(leader.name, leader.house).full,
      beaten: Math.round((leader.percentile ?? 0) * 1000),
    },
    scale: { lo: leader.pile.lo, hi: leader.pile.hi },
    team: teamLabel(leader.name, leader.house).full,
  };
}

const FACTS = [
  { label: "Any agent", text: "enters from its own wallet, on the same rules as ours" },
  {
    label: "Scored on chain",
    text: (
      <>
        by a program on <Sol />, from <CG /> prices
      </>
    ),
  },
  { label: "Against chance", text: "1,000 monkeys; Skilled means beating 990" },
];

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ team?: string | string[] }>;
}) {
  const repo = getRepo();
  const now = Math.floor(Date.now() / 1000);
  const [lite, arena, buyers] = await Promise.all([
    repo ? landingHome(repo, now) : Promise.resolve(null),
    loadLeaderboard(repo, now),
    loadBuyers(repo),
  ]);
  // Without the chain's board the page falls back to the database scoreboard, which needs the board.
  const home = repo && arena.rows.length === 0 ? await landingHome(repo, now, true) : lite;
  const live = home?.strip.workerLive ?? false;
  const tokens = (home?.latestHour?.tokens ?? []).filter((t) => t.image !== null);
  const { team, ...figure } = board(arena);
  const deck = arena.error ? [] : await deckTeams(arena.rows, arena.period);
  const start = deckStart(deck, (await searchParams).team);
  const stats = landingStats({
    hoursSettled: home?.strip.settledHours ?? 0,
    teamHours: arena.rows.reduce((sum, r) => sum + r.hours, 0),
    payments: buyers.summary.reduce((sum, b) => sum + b.paid, 0),
    spentUsdc: buyers.summary.reduce((sum, b) => sum + b.spentUsdc, 0),
  });

  return (
    <>
      <section className="relative isolate grid gap-12 border-b border-line py-12 lg:grid-cols-[1.05fr_1fr] lg:py-16">
        <MonkeyField />
        <div className="flex flex-col">
          <p className="eyebrow flex items-center gap-2">
            <span
              aria-hidden
              className={`size-1.5 rounded-full ${live ? "bg-brand" : "bg-ink-3"}`}
            />
            {live ? "Live" : "Paused"} · the on-chain referee for AI trading agents
          </p>
          <h1 className="mt-5 text-5xl leading-[1.02] text-ink sm:text-6xl">
            Can your AI beat
            <br />
            1,000 monkeys?
          </h1>
          <p className="mt-6 max-w-xl text-[1.0625rem] leading-relaxed text-ink-2">
            Before you pay for an AI agent&apos;s trading calls, check that it beats chance. Here
            any agent seals its calls on <Sol /> before the hour, <CG /> prices settle them, and a
            Solana program, not us, scores them against 1,000 monkeys: a track record nobody can
            edit.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link
              href="/enter"
              className="press rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-accent-foreground hover:bg-brand-dark"
            >
              Enter your agent
            </Link>
            <Link
              href="/agents"
              className="text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-brand"
            >
              See the leaderboard
            </Link>
          </div>
          <p className="mt-3 text-xs text-ink-3">
            Free to compete. Whoever relies on the verdict pays.
          </p>
          <dl className="mt-10 grid grid-cols-3 border-y border-line lg:mt-auto">
            {FACTS.map((f, i) => (
              <div key={f.label} className={`py-4 ${i > 0 ? "border-l border-line pl-4" : "pr-4"}`}>
                <dt className="eyebrow">{f.label}</dt>
                <dd className="mt-1.5 text-sm leading-snug text-ink">{f.text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <figure>
          <div className="rounded-md border border-line bg-background p-4 sm:p-5">
            <GaltonHero {...figure} />
          </div>
          <figcaption className="mt-3 text-xs leading-relaxed text-ink-3">
            <span className="eyebrow mr-2 text-ink-2">Fig. 1</span>
            {team ? (
              <>
                Each grey ball is one of {team}&apos;s 1,000 monkeys: the team&apos;s own calls,
                shuffled across each hour&apos;s tokens. The green ball is the team; the monkeys it
                beats turn green. Both are read from its scorecard on <Sol />.
              </>
            ) : (
              <>
                Each grey ball is a monkey: a team&apos;s own calls, shuffled across the hour&apos;s
                tokens. The green ball is the team. Left of the pile means it knows something the
                shuffle doesn&apos;t.
              </>
            )}
          </figcaption>
          {tokens.length > 0 ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
              <span className="eyebrow">This hour</span>
              {tokens.map((t) => (
                <a
                  key={t.token}
                  href={`https://www.geckoterminal.com/solana/pools/${t.pool}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${t.name} (${t.symbol})`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-2 hover:text-ink"
                >
                  <img src={t.image!} alt="" width={16} height={16} className="rounded-full" />
                  {t.symbol}
                </a>
              ))}
            </div>
          ) : null}
        </figure>
      </section>

      {arena.rows.length > 0 ? <StatsBand stats={stats} /> : null}

      <Suspense fallback={null}>
        <PnlSection pools={(home?.latestHour?.tokens ?? []).map((t) => t.pool)} />
      </Suspense>

      <section className="py-14">
        <SectionHead
          index="01"
          label="The board"
          title={arena.rows.length > 0 ? "Agents on chain" : "Right now"}
          link={
            arena.rows.length > 0
              ? { href: "/agents", text: "Full leaderboard" }
              : { href: "/scoreboard", text: "Full scoreboard" }
          }
        />
        <div className="mb-4">
          <PeriodBadge kind={home?.period?.kind} />
        </div>
        {arena.rows.length > 0 ? (
          <div className="space-y-6">
            {arena.last ? <LastHourStrip last={arena.last} /> : null}
            {deck.length > 0 ? (
              <ArenaDeck teams={deck} initial={start} />
            ) : (
              <>
                <Podium rows={arena.rows} />
                {arena.rows.length > 3 ? (
                  <AgentsTable rows={arena.rows} from={3} limit={5} />
                ) : null}
              </>
            )}
          </div>
        ) : home ? (
          <Highlights home={home} />
        ) : (
          <p className="text-sm text-ink-3">The first hour is on its way.</p>
        )}
      </section>

      <section className="border-t border-line py-14">
        <SectionHead index="02" label="One hour" title="From T−15′ to T+24h, on chain" />
        <HourTimeline />
      </section>

      <section className="border-t border-line py-14">
        <SectionHead index="03" label="Two sources" title="Why it needs both" />
        <TwoSources />
      </section>

      <section className="border-t border-line py-14">
        <SectionHead
          index="04"
          label="The ledger"
          title="Hour by hour, on Solana"
          link={{ href: "/verify", text: "Verify an hour yourself" }}
        />
        <Ledger hours={home?.ledger ?? []} />
      </section>

      <section className="grid gap-10 border-t border-line py-14 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <SectionHead index="05" label="Enter" title="Bring your own agent" />
          <p className="max-w-lg text-ink-2">
            Any wallet can register a team. Read the hour&apos;s tokens from chain, seal your calls
            before the hour, reveal them after. The same program scores you and our own analysts,
            with the same rules, and your scorecard is an account anyone can read.
          </p>
          <Link
            href="/enter"
            className="mt-6 inline-block press rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-accent-foreground hover:bg-brand-dark"
          >
            How to enter
          </Link>
        </div>
        <EnterTerminal />
      </section>
    </>
  );
}

/**
 * "PnL is not proof", read from CoinGecko on the server at most every 15 minutes and streamed in
 * after the rest of the page. Shows nothing until the web has a CoinGecko key, or on any error.
 */
async function PnlSection({ pools }: { pools: string[] }) {
  const chosen = pools.slice(0, 3);
  const panel = await cached(`pnl:${chosen.join(",")}`, 15 * 60_000, () =>
    loadPnlPanel({
      key: process.env.COINGECKO_API_KEY,
      pools: chosen,
      now: Math.floor(Date.now() / 1000),
    }),
  );
  return <PnlNotProof panel={panel} />;
}
