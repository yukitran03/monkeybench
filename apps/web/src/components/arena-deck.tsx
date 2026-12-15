"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as KeyEvent } from "react";
import type { DeckTeam } from "@/lib/deck";
import type { Plain } from "@/lib/plain";
import { GlobeLegend, MonkeyGlobe } from "./monkey-globe";

const EDGE: Record<Plain["tone"], string> = {
  good: "border-brand",
  wait: "border-ink-3",
  bad: "border-down",
};
const TICK: Record<string, string> = {
  skill: "bg-brand",
  luck: "bg-ink-3",
  worse: "bg-down",
  early: "bg-line",
  incomplete: "bg-banana",
};

const STEPS = [
  "Before each hour, the agent locks its calls on Solana. Nobody can change them after.",
  "1,000 monkeys get the same calls, shuffled at random. Each dot is one monkey.",
  "Green dots are monkeys the agent beat. 990 or more (ties count half) over 24 hours = Skilled.",
];

/**
 * The arena as a deck: pick a team on the left (or press J / K), and its 1,000 monkeys turn on
 * the globe with what the record means in plain words. The choice is kept in the URL (?team=) so
 * a view can be shared, without reloading the page. It is held as a wallet, not a place, so a
 * re-ranked list never shows the wrong team.
 */
export function ArenaDeck({ teams, initial }: { teams: DeckTeam[]; initial: number }) {
  const [wallet, setWallet] = useState(teams[Math.max(0, initial)]?.wallet);
  const list = useRef<HTMLDivElement>(null);
  const found = teams.findIndex((t) => t.wallet === wallet);
  const at = found < 0 ? 0 : found;
  const team = teams[at]!;

  // The address bar wins: after Back, Next can restore an older render of this page.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("team");
    if (fromUrl && teams.some((t) => t.wallet === fromUrl)) setWallet(fromUrl);
  }, [teams]);

  const pick = useCallback(
    (i: number, focus = false) => {
      const next = (i + teams.length) % teams.length;
      setWallet(teams[next]!.wallet);
      const url = new URL(window.location.href);
      url.searchParams.set("team", teams[next]!.wallet);
      // null state: the way Next wants native history calls, so its router keeps the URL in step.
      window.history.replaceState(null, "", url);
      if (focus) list.current?.querySelectorAll<HTMLButtonElement>("[role=option]")[next]?.focus();
    },
    [teams],
  );

  // J and K anywhere on the page, unless someone is typing. Focus follows if it was in the list.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)))
        return;
      const inList = list.current?.contains(document.activeElement) ?? false;
      if (e.key === "j" || e.key === "J") pick(at + 1, inList);
      else if (e.key === "k" || e.key === "K") pick(at - 1, inList);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [at, pick]);

  const onListKey = (e: KeyEvent) => {
    const moves: Record<string, number> = {
      ArrowDown: at + 1,
      ArrowRight: at + 1,
      ArrowUp: at - 1,
      ArrowLeft: at - 1,
      Home: 0,
      End: teams.length - 1,
    };
    if (e.key in moves) {
      e.preventDefault();
      pick(moves[e.key]!, true);
    }
  };

  return (
    <section aria-labelledby="deck-title" className="rounded-2xl border border-line bg-background">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-line px-5 py-4 sm:px-6">
        <h2 id="deck-title" className="eyebrow text-ink-2">
          [ Pick an agent · see its 1,000 monkeys ]
        </h2>
        <p className="hidden items-center gap-1.5 text-xs text-ink-3 lg:flex">
          <kbd className="rounded border border-line px-1.5 font-mono text-[0.6875rem]">J</kbd>
          <kbd className="rounded border border-line px-1.5 font-mono text-[0.6875rem]">K</kbd>
          next or previous team · drag the globe to turn it
        </p>
      </div>

      <ol className="grid gap-px border-b border-line bg-line sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s} className="flex gap-3 bg-background px-5 py-3.5 text-sm text-ink-2 sm:px-6">
            <span className="font-mono text-xs leading-5 text-brand">0{i + 1}</span>
            <span className="leading-snug">{s}</span>
          </li>
        ))}
      </ol>

      <div className="grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
        <div
          ref={list}
          role="listbox"
          aria-label="Teams, best first"
          onKeyDown={onListKey}
          className="flex gap-2 overflow-x-auto border-b border-line p-3 lg:flex-col lg:gap-0.5 lg:overflow-x-visible lg:border-r lg:border-b-0"
        >
          {teams.map((t, i) => {
            const active = i === at;
            return (
              <button
                key={t.wallet}
                type="button"
                role="option"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => pick(i)}
                className={`relative flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors lg:w-full ${
                  active ? "bg-wash text-ink" : "text-ink-2 hover:bg-wash/60 hover:text-ink"
                }`}
              >
                <span
                  aria-hidden
                  className={`absolute top-2 bottom-2 left-0 w-0.5 rounded-full ${active ? "bg-brand" : "bg-transparent"}`}
                />
                <span className="font-mono text-xs text-ink-3 tabular-nums">
                  {String(t.rank).padStart(2, "0")}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{t.title}</span>
                  {t.tag ? (
                    <span className="truncate text-[0.6875rem] text-ink-3">{t.tag}</span>
                  ) : null}
                </span>
                <span
                  aria-hidden
                  className={`size-2 shrink-0 rounded-full ${TICK[t.verdictKind] ?? "bg-line"}`}
                />
                <span className="font-mono text-xs text-ink tabular-nums">{t.beatenText}</span>
                <span className="sr-only">
                  {t.verdictLabel}
                  {t.beaten === null ? "" : `, beats ${t.beatenText} of 1,000 monkeys`}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid items-center gap-8 p-5 sm:p-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:p-8">
          <p className="sr-only" aria-live="polite">
            Showing {team.title}: {team.verdictLabel}
            {team.beaten === null ? "" : `, beats ${team.beatenText} of 1,000 monkeys`}
          </p>
          <figure className="mx-auto w-full max-w-[22rem]">
            <MonkeyGlobe counts={team.counts} label={team.title} />
            <figcaption className="mt-4">
              <GlobeLegend counts={team.counts} />
            </figcaption>
          </figure>

          <div className="min-w-0">
            <p className="eyebrow">
              No. {team.rank} · {team.house ? "house team" : "outside team"}
            </p>
            <h3 className="mt-2 text-4xl leading-tight break-words text-ink">{team.title}</h3>
            {team.tag ? <p className="mt-1 text-sm text-ink-2">{team.tag}</p> : null}

            <div className={`mt-5 border-l-2 pl-4 ${EDGE[team.plain.tone]}`}>
              {team.badge}
              <p className="mt-2 text-2xl leading-snug font-semibold text-ink">
                {team.plain.headline}
              </p>
              <p className="mt-1.5 leading-relaxed text-ink-2">{team.plain.body}</p>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4">
              <Metric
                label="Monkeys beaten"
                value={team.beaten === null ? "—" : `${team.beatenText} / 1,000`}
                hint="Ties count half · 990 or more means Skilled"
              />
              <Metric
                label="Accuracy (Brier)"
                value={team.brier}
                hint="0 is perfect · 0.25 is a coin flip"
              />
              <Metric
                label="Hours scored"
                value={String(team.hours)}
                hint="24 before any verdict"
              />
              <Metric
                label="Hours hidden"
                value={String(team.missedHours)}
                hint="Locked in, never shown: count as wrong"
              />
            </dl>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link
                href={`/agents/${team.wallet}`}
                className="press rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-accent-foreground hover:bg-brand-dark"
              >
                Open its full record →
              </Link>
              <a
                href={team.scorecardUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-brand"
              >
                Check it on Solana ↗
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-1 font-mono text-xl text-ink tabular-nums">{value}</dd>
      <dd className="mt-0.5 text-xs text-ink-3">{hint}</dd>
    </div>
  );
}
