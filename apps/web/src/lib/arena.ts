import { histogram } from "@monkeybench/core";
import {
  ACCOUNT,
  PROGRAM_ID,
  cardView,
  decodeEntrant,
  decodeEntry,
  decodeOutcomes,
  decodeScorecard,
  emptyCard,
  monkeySeed,
  outcomesPda,
  scoreHour,
  type EntryAccount,
  type OutcomesAccount,
  type ScorecardAccount,
} from "@monkeybench/chain";
import { getBase58Decoder, type Address } from "@solana/kit";
import { HOUSE_WALLETS } from "./house";
import { TIER, verdict, type Verdict } from "./verdict";
import { rpc } from "./verify";

/** What the arena pages read from chain. Tests swap in a fake. */
export interface ArenaReader {
  /** Every scorecard of a period. */
  scorecards(period: string): Promise<ScorecardAccount[]>;
  /** Every registered team: its entrant address, wallet and name. */
  entrants(): Promise<{ address: string; authority: string; name: string }[]>;
  /** A team's revealed and forfeited hours, every period. */
  entries(entrant: string): Promise<EntryAccount[]>;
  /** Every revealed and forfeited hour of a period, all teams. */
  periodEntries(period: string): Promise<EntryAccount[]>;
  /** The posted outcomes of several hours at once; an hour without any is left out. */
  outcomesMany(ts: readonly number[]): Promise<Map<number, OutcomesAccount>>;
  /** Every hour that had a Round. */
  roundTimes(): Promise<number[]>;
  /** The wallets of Monkeybench's own teams. */
  house: ReadonlySet<string>;
}

export interface AgentRow {
  name: string;
  wallet: string;
  entrant: string;
  /** One of Monkeybench's own teams (by wallet), run under the same rules as anyone's. */
  house: boolean;
  hours: number;
  calls: number;
  missedHours: number;
  /** Brier with missed calls as 1; null before the first scored hour. */
  brier: number | null;
  /** Share of the 1,000 monkeys the team beats (ties half). */
  percentile: number | null;
  monkeysWorse: number;
  /** Hours entered (scored or missed) over the hours that had a Round since the first. */
  coverage: number | null;
  firstT: number;
  lastT: number;
  /** What the record says in words: skilled, no edge yet, worse than luck, too early, incomplete. */
  verdict: Verdict;
  /** The team's 1,000 monkeys and the team, as a histogram; null before the first scored call. */
  pile: Pile | null;
}

/** A team's 1,000 monkeys as a histogram, and where the team itself lands on the same scale. */
export interface Pile {
  /** Monkeys per bin, lowest (best) Brier on the left. */
  counts: number[];
  /** The team's place on the axis, 0 (left edge) to 1 (right edge). */
  at: number;
  /** Brier per call at the axis's two ends. */
  lo: number;
  hi: number;
}

const BRIER_UNIT = 100_000_000;

/**
 * The program's own comparison, drawn: each monkey's Brier sum against the team's, over the same
 * scored calls (a missed call is in neither). Null before the first scored call.
 */
export function pileOf(
  card: { monkeyTotals: readonly bigint[]; brierSum: bigint; calls: number },
  bins = 15,
): Pile | null {
  if (card.calls === 0 || card.monkeyTotals.length === 0) return null;
  const monkeys = card.monkeyTotals.map(Number);
  const team = Number(card.brierSum);
  const min = Math.min(team, ...monkeys);
  const max = Math.max(team, ...monkeys);
  const perCall = (v: number) => v / card.calls / BRIER_UNIT;
  if (max === min) {
    const counts = new Array<number>(bins).fill(0);
    counts[Math.floor(bins / 2)] = monkeys.length;
    return { counts, at: 0.5, lo: perCall(min), hi: perCall(max) };
  }
  return {
    counts: histogram(monkeys, bins, min, max),
    at: (team - min) / (max - min),
    lo: perCall(min),
    hi: perCall(max),
  };
}

export interface AgentHour {
  t: number;
  ps: number[];
  scored: number;
  brierHour: number;
  monkeysWorseHour: number;
  forfeited: boolean;
  /** Our own recomputation of the program's score from the posted outcomes. */
  recheck: "ok" | "mismatch" | "n/a";
}

const HOUR = 3600;
/** Outcomes go up at T+65′, so the newest hour that can count is the one that ended 65′ ago. */
const SETTLED_AFTER = 65 * 60;

function lastSettledHour(nowSec: number): number {
  return Math.floor((nowSec - SETTLED_AFTER) / HOUR) * HOUR;
}

function rowFor(
  team: { address: string; authority: string; name: string },
  card: ScorecardAccount,
  roundTimes: readonly number[],
  nowSec: number,
  house: boolean,
): AgentRow {
  const { brier, percentile } = cardView(card);
  const entered = card.hours + card.missedHours;
  const until = lastSettledHour(nowSec);
  const rounds =
    card.firstT > 0 ? roundTimes.filter((t) => t >= card.firstT && t <= until).length : 0;
  return {
    name: team.name,
    wallet: team.authority,
    entrant: team.address,
    house,
    hours: card.hours,
    calls: card.calls,
    missedHours: card.missedHours,
    brier,
    percentile,
    monkeysWorse: card.monkeysWorse,
    coverage: rounds > 0 ? Math.min(1, entered / rounds) : null,
    firstT: card.firstT,
    lastT: card.lastT,
    verdict: verdict({ hours: card.hours, percentile, missedHours: card.missedHours }),
    pile: pileOf(card),
  };
}

/**
 * The period's teams, best first: teams with a verdict, then those too early to judge, then
 * incomplete ones; inside each, by share of monkeys beaten, then by hours played.
 */
export async function leaderboard(
  reader: ArenaReader,
  period: string,
  nowSec: number,
): Promise<AgentRow[]> {
  const [cards, teams, roundTimes] = await Promise.all([
    reader.scorecards(period),
    reader.entrants(),
    reader.roundTimes(),
  ]);
  const byAddress = new Map(teams.map((t) => [t.address, t]));
  const rows: AgentRow[] = [];
  for (const card of cards) {
    const team = byAddress.get(card.entrant);
    if (team !== undefined)
      rows.push(rowFor(team, card, roundTimes, nowSec, reader.house.has(team.authority)));
  }
  return rows.sort(
    (a, b) =>
      TIER[a.verdict.kind] - TIER[b.verdict.kind] ||
      (b.percentile ?? -1) - (a.percentile ?? -1) ||
      b.hours - a.hours,
  );
}

/** Recomputes an hour's score from the posted outcomes and compares it with the record. */
function recheck(entry: EntryAccount, outcomes: OutcomesAccount | null): AgentHour["recheck"] {
  if (entry.forfeited || outcomes === null) return "n/a";
  const hour = scoreHour({
    ps: entry.ps,
    upMask: outcomes.upMask,
    voidMask: outcomes.voidMask,
    seedHex: monkeySeed(outcomes),
  });
  const same =
    hour.scored === entry.scored &&
    hour.brier === BigInt(entry.brierHour) &&
    hour.monkeyHour.filter((m) => m > hour.brier).length === entry.monkeysWorseHour &&
    hour.monkeyHour.filter((m) => m === hour.brier).length === entry.monkeysTiedHour;
  return same ? "ok" : "mismatch";
}

/** A wallet's team in a period: its row and every hour, newest first; null without a team. */
export async function agentCard(
  reader: ArenaReader,
  wallet: string,
  period: string,
  nowSec: number,
): Promise<{ row: AgentRow; hours: AgentHour[] } | null> {
  const team = (await reader.entrants()).find((t) => t.authority === wallet);
  if (team === undefined) return null;
  const card = (await reader.scorecards(period)).find((c) => c.entrant === team.address) ?? {
    ...emptyCard(),
    entrant: team.address as Address,
    period: period as Address,
  };
  const entries = (await reader.entries(team.address))
    .filter((e) => e.period === period)
    .sort((a, b) => b.t - a.t);
  const [outcomes, roundTimes] = await Promise.all([
    reader.outcomesMany(entries.map((e) => e.t)),
    reader.roundTimes(),
  ]);
  const hours: AgentHour[] = entries.map((entry) => ({
    t: entry.t,
    ps: entry.ps,
    scored: entry.scored,
    brierHour: entry.brierHour,
    monkeysWorseHour: entry.monkeysWorseHour,
    forfeited: entry.forfeited,
    recheck: recheck(entry, outcomes.get(entry.t) ?? null),
  }));
  return { row: rowFor(team, card, roundTimes, nowSec, reader.house.has(team.authority)), hours };
}

export interface LastHour {
  t: number;
  results: {
    name: string;
    wallet: string;
    house: boolean;
    monkeysWorse: number;
    scored: number;
    forfeited: boolean;
  }[];
}

/** Each team's result in the newest hour anyone revealed: best first, forfeits last. */
export async function lastHour(reader: ArenaReader, period: string): Promise<LastHour | null> {
  const [entries, teams] = await Promise.all([reader.periodEntries(period), reader.entrants()]);
  const t = Math.max(...entries.filter((e) => !e.forfeited).map((e) => e.t));
  if (!Number.isFinite(t)) return null;
  const byAddress = new Map(teams.map((team) => [team.address, team]));
  const results = entries
    .filter((e) => e.t === t)
    .flatMap((e) => {
      const team = byAddress.get(e.entrant);
      if (team === undefined) return [];
      return [
        {
          name: team.name,
          wallet: team.authority,
          house: reader.house.has(team.authority),
          monkeysWorse: e.monkeysWorseHour,
          scored: e.scored,
          forfeited: e.forfeited,
        },
      ];
    })
    .sort((a, b) => Number(a.forfeited) - Number(b.forfeited) || b.monkeysWorse - a.monkeysWorse);
  return { t, results };
}

type Cache = <T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  opts?: { staleMs?: number },
) => Promise<T>;

/**
 * The same reads, each kept for `ttlMs` under one key per kind of account, so the board, the last
 * hour, the buyers and every team's page share one read of each instead of asking a public RPC
 * (which answers 429 when asked too often) for it again. Outcomes keep their own lifelong store.
 */
export function cachedReader(base: ArenaReader, ttlMs: number, cache: Cache): ArenaReader {
  return {
    house: base.house,
    scorecards: (period) => cache(`rpc:scorecards:${period}`, ttlMs, () => base.scorecards(period)),
    entrants: () => cache("rpc:entrants", ttlMs, () => base.entrants()),
    // Only that team's page reads its hours, so they are read fresh once expired (falling back to
    // the last good read on failure): the page then never pairs a newer scorecard with older hours.
    entries: (entrant) =>
      cache(`rpc:entries:${entrant}`, ttlMs, () => base.entries(entrant), { staleMs: 0 }),
    periodEntries: (period) =>
      cache(`rpc:periodEntries:${period}`, ttlMs, () => base.periodEntries(period)),
    outcomesMany: (ts) => base.outcomesMany(ts),
    roundTimes: () => cache("rpc:roundTimes", ttlMs, () => base.roundTimes()),
  };
}

/** JSON with bigints as strings. */
export function toJson(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) => (typeof v === "bigint" ? v.toString() : v));
}

// The real reader: getProgramAccounts with a size and discriminator filter per account type.

const b58 = (bytes: readonly number[]) => getBase58Decoder().decode(new Uint8Array(bytes));
const fromBase64 = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));

type Filter = { dataSize: number } | { memcmp: { offset: number; bytes: string } };

async function programAccounts(
  rpcUrl: string,
  size: number,
  discriminator: readonly number[],
  more: Filter[] = [],
  dataSlice?: { offset: number; length: number },
): Promise<{ pubkey: string; data: Uint8Array }[]> {
  const result = await rpc<{ pubkey: string; account: { data: [string, string] } }[]>(
    rpcUrl,
    "getProgramAccounts",
    [
      PROGRAM_ID,
      {
        encoding: "base64",
        commitment: "confirmed",
        filters: [
          { dataSize: size },
          { memcmp: { offset: 0, bytes: b58(discriminator) } },
          ...more,
        ],
        ...(dataSlice ? { dataSlice } : {}),
      },
    ],
  );
  return result.map((a) => ({ pubkey: a.pubkey, data: fromBase64(a.account.data[0]) }));
}

/** Posted outcomes never change, so they are kept for the life of the server. */
const OUTCOMES = new Map<number, OutcomesAccount>();

/** Reads the arena straight from a Solana RPC. */
export function arenaReader(rpcUrl: string): ArenaReader {
  return {
    house: HOUSE_WALLETS,
    async scorecards(period) {
      const found = await programAccounts(rpcUrl, 8120, ACCOUNT.Scorecard, [
        { memcmp: { offset: 8064, bytes: period } },
      ]);
      return found.map((a) => decodeScorecard(a.data)).filter((c) => c !== null);
    },
    async entrants() {
      const found = await programAccounts(rpcUrl, 85, ACCOUNT.Entrant);
      return found.flatMap((a) => {
        const team = decodeEntrant(a.data);
        return team ? [{ address: a.pubkey, authority: team.authority, name: team.name }] : [];
      });
    },
    async entries(entrant) {
      const found = await programAccounts(rpcUrl, 152, ACCOUNT.Entry, [
        { memcmp: { offset: 40, bytes: entrant } },
      ]);
      return found.map((a) => decodeEntry(a.data)).filter((e) => e !== null);
    },
    async periodEntries(period) {
      const found = await programAccounts(rpcUrl, 152, ACCOUNT.Entry, [
        { memcmp: { offset: 72, bytes: period } },
      ]);
      return found.map((a) => decodeEntry(a.data)).filter((e) => e !== null);
    },
    async outcomesMany(ts) {
      const wanted = [...new Set(ts)].filter((t) => !OUTCOMES.has(t));
      for (let i = 0; i < wanted.length; i += 100) {
        const chunk = wanted.slice(i, i + 100);
        const addresses = await Promise.all(chunk.map((t) => outcomesPda(t)));
        const result = await rpc<{ value: ({ owner: string; data: [string, string] } | null)[] }>(
          rpcUrl,
          "getMultipleAccounts",
          [addresses, { encoding: "base64", commitment: "confirmed" }],
        );
        result.value.forEach((account, k) => {
          if (account === null || account.owner !== PROGRAM_ID) return;
          const decoded = decodeOutcomes(fromBase64(account.data[0]));
          if (decoded !== null) OUTCOMES.set(chunk[k]!, decoded);
        });
      }
      return new Map(ts.flatMap((t) => (OUTCOMES.has(t) ? [[t, OUTCOMES.get(t)!]] : [])));
    },
    async roundTimes() {
      // Only each Round's hour: 8 bytes after the discriminator.
      const found = await programAccounts(rpcUrl, 778, ACCOUNT.Round, [], { offset: 8, length: 8 });
      return found.map((r) => Number(new DataView(r.data.buffer).getBigInt64(0, true)));
    },
  };
}
