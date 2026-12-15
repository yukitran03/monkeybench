import {
  brier,
  computeScoreboard,
  histogram,
  parseVariant,
  twinOf,
  type Scoreboard,
  type UniverseEntry,
  type Variant,
  type VariantScore,
} from "@monkeybench/core";
import { scoreRows, type Batch, type Repo } from "@monkeybench/db";
import { PAGE_SIZE, pageCount, pageParam } from "./pages";

const REVEALED = new Set(["settled", "lessoned"]);
const SEALED = new Set(["committed", "settled", "lessoned"]);

/** One of the hour's tokens as the website shows it. */
export interface TokenView {
  token: string;
  symbol: string;
  name: string;
  image: string | null;
  pool: string;
  reserveUsd: number;
  c: number;
  price: number | null;
  change1h: number | null;
  change24h: number | null;
  volH1: number | null;
}

export interface BatchView {
  t: number;
  status: string;
  memoSig: string | null;
  batchHash: string | null;
  callsRoot: string | null;
  snapshotRoot: string | null;
  callCount: number;
  settleSig: string | null;
  settleHash: string | null;
  error: string | null;
}

export interface CallView {
  t: number;
  variant: string;
  analyst: string;
  memory: boolean;
  token: string;
  symbol: string;
  p: number;
  reason: string;
  y: 0 | 1 | null;
  void: boolean;
  brier: number | null;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null ? (v as Obj) : {});
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

function parseBody(body: string): Obj {
  if (!body) return {};
  try {
    return obj(obj(obj(JSON.parse(body) as unknown).data).attributes);
  } catch {
    return {};
  }
}

function callCount(batch: Batch): number {
  try {
    return num(obj(JSON.parse(batch.batchJson ?? "{}") as unknown).callCount) ?? 0;
  } catch {
    return 0;
  }
}

function batchView(b: Batch): BatchView {
  return {
    t: b.t,
    status: b.status,
    memoSig: b.memoSig,
    batchHash: b.batchHash,
    callsRoot: b.callsRoot,
    snapshotRoot: b.snapshotRoot,
    callCount: callCount(b),
    settleSig: b.settleSig,
    settleHash: b.settleHash,
    error: b.error,
  };
}

/** The hour's tokens with name, logo, price and moves from the CoinGecko responses sealed that hour. */
async function tokenViews(repo: Repo, b: Batch): Promise<TokenView[]> {
  const universe = (b.universe ?? []) as UniverseEntry[];
  const rows = (await repo.snapshotsFor(b.t)).filter((r) => r.status === 200 && r.body !== "");
  const newest = (suffix: string) =>
    rows.filter((r) => r.path.endsWith(suffix)).sort((a, c) => c.fetchedAt - a.fetchedAt)[0];

  return Promise.all(
    universe.map(async (e) => {
      let info = parseBody(newest(`/tokens/${e.token}/info`)?.body ?? "");
      if (Object.keys(info).length === 0)
        info = obj(
          obj(obj(await repo.latestInfo(e.token, 0).catch(() => undefined)).data).attributes,
        );
      const pool = parseBody(newest(`/pools/${e.pool}`)?.body ?? "");
      const image = obj(info.image);
      const change = obj(pool.price_change_percentage);
      return {
        token: e.token,
        symbol: e.symbol,
        name: str(info.name) ?? e.symbol,
        image: str(image.small) ?? str(image.thumb) ?? str(info.image_url),
        pool: e.pool,
        reserveUsd: e.reserveUsd,
        c: e.c,
        price: num(pool.base_token_price_usd),
        change1h: num(change.h1),
        change24h: num(change.h24),
        volH1: num(obj(pool.volume_usd).h1),
      };
    }),
  );
}

/** Mean Brier of each variant's made, non-void calls, one value per settled hour, oldest first. */
function hourlySeries(rows: Awaited<ReturnType<typeof scoreRows>>): Record<string, number[]> {
  const byVariant = new Map<string, Map<number, number[]>>();
  for (const r of rows) {
    if (r.void || r.missed || r.p === null || r.y === null) continue;
    const hours = byVariant.get(r.variant) ?? new Map<number, number[]>();
    const list = hours.get(r.t) ?? [];
    list.push(brier(r.p, r.y));
    hours.set(r.t, list);
    byVariant.set(r.variant, hours);
  }
  return Object.fromEntries(
    [...byVariant].map(([variant, hours]) => [
      variant,
      [...hours.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([, xs]) => xs.reduce((a, b) => a + b, 0) / xs.length),
    ]),
  );
}

async function currentBoard(repo: Repo, M: number) {
  const period = (await repo.currentPeriod()) ?? null;
  if (period === null)
    return { period, board: null as Scoreboard | null, series: {} as Record<string, number[]> };
  const rows = await scoreRows(repo, period.id);
  return {
    period,
    board: rows.length > 0 && M > 0 ? computeScoreboard(rows, M) : null,
    series: hourlySeries(rows),
  };
}

/** Official scores count; shakedown hours are shown but not counted; sample data is made up. */
export type PeriodKind = "official" | "shakedown" | "sample";

export interface HomeView {
  period: { id: number; official: boolean; startT: number | null; kind: PeriodKind } | null;
  strip: {
    settledHours: number;
    sealedCalls: number;
    missedHours: number;
    baseRate: number | null;
    nextT: number;
    /** The worker beat within the last 10 minutes. */
    workerLive: boolean;
  };
  scoreboard: Scoreboard | null;
  /** Per variant, the mean Brier of each settled hour, oldest first (for sparklines). */
  series: Record<string, number[]>;
  latestHour: { t: number; status: string; tokens: TokenView[] } | null;
  nextSealed: {
    t: number;
    memoSig: string | null;
    batchHash: string | null;
    callCount: number;
  } | null;
  /** The newest hours and their Solana transactions: the house seal and settle, the arena round. */
  ledger: LedgerHour[];
}

export interface LedgerHour {
  t: number;
  status: string;
  sealSig: string | null;
  settleSig: string | null;
  roundSig: string | null;
  outcomesSig: string | null;
}

const LEDGER_HOURS = 6;

const WORKER_LIVE_SEC = 10 * 60;

/**
 * Everything the scoreboard page shows, read from the database. M = 0 skips the 1,000-monkey board,
 * the costly part, for a page that shows none of it (the landing page).
 */
export async function loadHome(repo: Repo, nowSec: number, M = 1000): Promise<HomeView> {
  const { period, board, series } = await currentBoard(repo, M);
  const recent = await repo.recentBatches(500);
  const inPeriod = period ? recent.filter((b) => b.periodId === period.id) : [];
  const withTokens = recent.find(
    (b) => Array.isArray(b.universe) && (b.universe as unknown[]).length > 0,
  );
  const sealed = recent.find((b) => b.status === "committed");
  const beat = await repo.lastBeat();

  return {
    period: period
      ? {
          id: period.id,
          official: period.official,
          startT: period.startT,
          kind: period.official
            ? "official"
            : period.configHash === "sample-data"
              ? "sample"
              : "shakedown",
        }
      : null,
    strip: {
      settledHours: inPeriod.filter((b) => REVEALED.has(b.status)).length,
      sealedCalls: inPeriod
        .filter((b) => SEALED.has(b.status))
        .reduce((s, b) => s + callCount(b), 0),
      missedHours: inPeriod.filter((b) => b.status === "missed").length,
      baseRate: board?.climatology ?? null,
      nextT: Math.floor(nowSec / 3600) * 3600 + 3600,
      workerLive: beat !== undefined && nowSec - beat.at.getTime() / 1000 < WORKER_LIVE_SEC,
    },
    scoreboard: board,
    series,
    latestHour: withTokens
      ? { t: withTokens.t, status: withTokens.status, tokens: await tokenViews(repo, withTokens) }
      : null,
    ledger: await Promise.all(
      recent
        .filter((b) => b.status !== "pending")
        .slice(0, LEDGER_HOURS)
        .map(async (b) => {
          // The worker owns the schema; until it has migrated, the arena columns stay empty.
          const round = await repo.getArenaRound(b.t).catch(() => undefined);
          return {
            t: b.t,
            status: b.status,
            sealSig: b.memoSig,
            settleSig: b.settleSig,
            roundSig: round?.roundSig ?? null,
            outcomesSig: round?.outcomesSig ?? null,
          };
        }),
    ),
    nextSealed: sealed
      ? {
          t: sealed.t,
          memoSig: sealed.memoSig,
          batchHash: sealed.batchHash,
          callCount: callCount(sealed),
        }
      : null,
  };
}

export interface HourRow {
  t: number;
  status: string;
  reason: string | null;
  callCount: number;
  tokenCount: number;
  memoSig: string | null;
}

/** The newest hours, including missed and skipped ones with their reason. */
/** One page of the hours list, newest first; a page past the end serves the oldest hours. */
export async function loadHourPage(
  repo: Repo,
  asked: string | string[] | undefined,
  size = PAGE_SIZE,
): Promise<{ hours: HourRow[]; page: number; pages: number; total: number }> {
  const total = await repo.countBatches();
  const pages = pageCount(total, size);
  const page = pageParam(asked, pages);
  return { hours: await loadHours(repo, size, (page - 1) * size), page, pages, total };
}

export async function loadHours(repo: Repo, limit: number, offset = 0): Promise<HourRow[]> {
  return (await repo.recentBatches(limit, offset)).map((b) => ({
    t: b.t,
    status: b.status,
    reason: b.error,
    callCount: callCount(b),
    tokenCount: Array.isArray(b.universe) ? (b.universe as unknown[]).length : 0,
    memoSig: b.memoSig,
  }));
}

async function callViews(repo: Repo, b: Batch, variant?: string): Promise<CallView[]> {
  const symbols = new Map(((b.universe ?? []) as UniverseEntry[]).map((e) => [e.token, e.symbol]));
  const outcomes = new Map((await repo.outcomesFor(b.t)).map((o) => [o.token, o]));
  return (await repo.callsFor(b.t))
    .filter((c) => variant === undefined || c.variant === variant)
    .map((c) => {
      const o = outcomes.get(c.token);
      const y = (o?.y ?? null) as 0 | 1 | null;
      return {
        t: b.t,
        variant: c.variant,
        analyst: c.analyst,
        memory: c.memory,
        token: c.token,
        symbol: symbols.get(c.token) ?? c.token,
        p: c.p,
        reason: c.reason,
        y,
        void: o?.void ?? true,
        brier: y === null || o?.void ? null : brier(c.p, y),
      };
    });
}

export interface HourView {
  batch: BatchView;
  /** The exact committed record, so anyone can hash it and compare with the memo. */
  batchJson: string | null;
  revealed: boolean;
  tokens: TokenView[];
  calls: CallView[];
  /** The period the hour was sealed under: its on-chain Period is derived from these two. */
  period: { configHash: string; startT: number | null } | null;
}

/** One hour. Calls, probabilities and reasons stay hidden until the hour is settled. */
export async function loadHour(repo: Repo, t: number): Promise<HourView | null> {
  const b = await repo.getBatch(t);
  if (b === undefined) return null;
  const revealed = REVEALED.has(b.status);
  return {
    batch: batchView(b),
    batchJson: b.batchJson,
    revealed,
    tokens: await tokenViews(repo, b),
    calls: revealed ? await callViews(repo, b) : [],
    period: await periodOf(repo, b),
  };
}

async function periodOf(repo: Repo, b: Batch): Promise<HourView["period"]> {
  if (b.periodId == null) return null;
  const period = await repo.getPeriod(b.periodId);
  return period ? { configHash: period.configHash, startT: period.startT } : null;
}

export interface AnalystView {
  variant: Variant;
  analyst: string;
  memory: boolean;
  score: VariantScore | null;
  histogram: number[];
  range: { min: number; max: number };
  lessons: { text: string; sourceT: number; createdAt: Date }[];
  recentCalls: CallView[];
  /** Name and logo of every token in `recentCalls`. */
  tokens: TokenView[];
}

const BINS = 40;

type Board = Awaited<ReturnType<typeof currentBoard>>;

/** One analyst variant: its scores, its monkeys, its lessons and its recent revealed calls. */
export async function loadAnalyst(repo: Repo, variant: Variant, M = 1000): Promise<AnalystView> {
  return analystFrom(repo, variant, await currentBoard(repo, M));
}

/** A variant and its memory twin, scored once. */
export async function loadAnalystPair(
  repo: Repo,
  variant: Variant,
  M = 1000,
): Promise<[AnalystView, AnalystView]> {
  const board = await currentBoard(repo, M);
  return Promise.all([
    analystFrom(repo, variant, board),
    analystFrom(repo, twinOf(variant), board),
  ]);
}

async function analystFrom(
  repo: Repo,
  variant: Variant,
  { period, board }: Board,
): Promise<AnalystView> {
  const { analyst, memory } = parseVariant(variant);
  const monkeys = board?.monkeys[variant] ?? [];
  const score = board?.variants.find((v) => v.variant === variant) ?? null;
  const values = score?.madeBrier != null ? [...monkeys, score.madeBrier] : monkeys;
  const min = values.length > 0 ? Math.min(...values) : 0;
  const max = values.length > 0 ? Math.max(...values) : 1;

  const settled = period ? await repo.settledBatches(period.id) : [];
  const recentCalls: CallView[] = [];
  const tokens = new Map<string, TokenView>();
  for (const b of [...settled].reverse()) {
    if (recentCalls.length >= 30) break;
    const calls = await callViews(repo, b, variant);
    if (calls.length === 0) continue;
    recentCalls.push(...calls);
    for (const tv of await tokenViews(repo, b)) if (!tokens.has(tv.token)) tokens.set(tv.token, tv);
  }
  const lessons = memory
    ? (await repo.lessonsBefore(analyst, new Date("2100-01-01T00:00:00Z")))
        .reverse()
        .map((l) => ({ text: l.text, sourceT: l.sourceT, createdAt: l.createdAt }))
    : [];

  return {
    variant,
    analyst,
    memory,
    score,
    histogram: histogram(monkeys, BINS, min, max),
    range: { min, max },
    lessons,
    recentCalls: recentCalls.slice(0, 30),
    tokens: [...tokens.values()],
  };
}
