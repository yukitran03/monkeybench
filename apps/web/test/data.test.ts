import { VARIANTS, parseVariant } from "@monkeybench/core";
import { createRepo, type Repo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { beforeEach, describe, expect, it } from "vitest";
import {
  loadAnalyst,
  loadAnalystPair,
  loadHome,
  loadHour,
  loadHourPage,
  loadHours,
} from "../src/lib/data";
import { landingHome } from "../src/lib/warm-pages";

const INFO = {
  data: {
    attributes: {
      name: "Alpha Token",
      symbol: "AAA",
      image: { small: "https://coin-images.coingecko.com/coins/images/1/small/a.png" },
    },
  },
};
const POOL = {
  data: {
    attributes: {
      base_token_price_usd: "0.00042",
      price_change_percentage: { h1: "3.5", h24: "-12.25" },
      volume_usd: { h1: "25000.5" },
      reserve_in_usd: "120000",
    },
  },
};

const T = 1_796_623_200;
const universe = [
  { token: "tokA", symbol: "AAA", pool: "poolA", reserveUsd: 120_000, c: 0.009, rank: 1 },
  { token: "tokB", symbol: "BBB", pool: "poolB", reserveUsd: 90_000, c: 0.01, rank: 2 },
];

let repo: Repo;
beforeEach(async () => {
  repo = createRepo(await createTestDb());
});

/** One hour taken to `status`, with calls for every variant, snapshots and (if settled) outcomes. */
async function hour(t: number, status: "committed" | "settled", periodId: number): Promise<void> {
  for (const s of ["pending", "universe", "snapshot", "analyzed"] as const)
    await repo.upsertBatch(t, { status: s });
  await repo.upsertBatch(t, {
    status: "committed",
    periodId,
    universe,
    memoSig: `sig-${t}`,
    batchHash: "ab".repeat(32),
    callsRoot: "cd".repeat(32),
    snapshotRoot: "ef".repeat(32),
    batchJson: JSON.stringify({ callCount: VARIANTS.length * universe.length }),
    committedAt: new Date(t * 1000 - 600_000),
  });
  await repo.insertSnapshots([
    {
      t,
      token: "tokA",
      kind: "safety",
      path: "/onchain/networks/solana/tokens/tokA/info",
      fetchedAt: t - 840,
      status: 200,
      bodySha256: "h",
      body: JSON.stringify(INFO),
    },
    {
      t,
      token: "tokA",
      kind: "flow",
      path: "/onchain/networks/solana/pools/poolA",
      fetchedAt: t - 840,
      status: 200,
      bodySha256: "h",
      body: JSON.stringify(POOL),
    },
  ]);
  await repo.insertCalls(
    VARIANTS.flatMap((variant) =>
      universe.map((u, i) => ({
        t,
        variant,
        ...parseVariant(variant),
        token: u.token,
        p: 0.6 - i * 0.3,
        reason: `why ${variant} ${u.token}`,
      })),
    ),
  );
  if (status === "settled") {
    const base = {
      t,
      entry: 1,
      exit: 1,
      ret: 0,
      c: 0.01,
      missingMinutes: 0,
      reason: null,
      void: false,
    };
    await repo.insertOutcomes([
      { ...base, token: "tokA", pool: "poolA", y: 1 },
      { ...base, token: "tokB", pool: "poolB", y: 0 },
    ]);
    await repo.upsertBatch(t, {
      status: "settled",
      settleSig: `settle-${t}`,
      settleHash: "12".repeat(32),
    });
  }
}

describe("loadHome", () => {
  it("says the worker is live only when its heartbeat is recent", async () => {
    const now = Math.floor(Date.now() / 1000);
    expect((await loadHome(repo, now, 50)).strip.workerLive).toBe(false);
    await repo.beat("tick");
    expect((await loadHome(repo, now, 50)).strip.workerLive).toBe(true);
    expect((await loadHome(repo, now + 3600, 50)).strip.workerLive).toBe(false);
  });

  it("skips the 1,000-monkey board when asked for no monkeys, keeping everything else", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "settled", period.id);
    await hour(T + 3600, "committed", period.id);
    const full = await loadHome(repo, T + 3600 - 300, 50);
    const lite = await loadHome(repo, T + 3600 - 300, 0);
    expect(full.scoreboard).not.toBeNull();
    expect(lite.scoreboard).toBeNull();
    expect(lite.strip).toEqual({ ...full.strip, baseRate: null });
    expect(lite.latestHour).toEqual(full.latestHour);
    expect(lite.ledger).toEqual(full.ledger);
    expect(lite.period).toEqual(full.period);
  });

  it("the landing view scores the board only when asked, for when there is no chain board", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "settled", period.id);
    await hour(T + 3600, "committed", period.id);
    expect((await landingHome(repo, T + 3600 - 300)).scoreboard).toBeNull();
    expect((await landingHome(repo, T + 3600 - 300, true)).scoreboard?.variants).toHaveLength(6);
  });

  it("returns empty states when nothing has run yet", async () => {
    const home = await loadHome(repo, T);
    expect(home.period).toBeNull();
    expect(home.scoreboard).toBeNull();
    expect(home.latestHour).toBeNull();
    expect(home.nextSealed).toBeNull();
    expect(home.strip).toMatchObject({ settledHours: 0, sealedCalls: 0, missedHours: 0 });
  });

  it("scores settled hours and shows the sealed one", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "settled", period.id);
    await hour(T + 3600, "committed", period.id);
    const home = await loadHome(repo, T + 3600 - 300, 50);
    expect(home.scoreboard?.variants).toHaveLength(6);
    expect(home.strip).toMatchObject({ settledHours: 1, sealedCalls: 24 });
    expect(home.nextSealed).toMatchObject({
      t: T + 3600,
      memoSig: `sig-${T + 3600}`,
      callCount: 12,
    });
    expect(home.latestHour?.t).toBe(T + 3600);
    expect(home.series["flow+mem"]).toHaveLength(1);
    expect(home.series["flow+mem"]?.[0]).toBeCloseTo((0.16 + 0.09) / 2, 9);
  });

  it("lists the newest hours' transactions on Solana, house and arena", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "settled", period.id);
    await hour(T + 3600, "committed", period.id);
    await repo.upsertArenaRound(T, {
      tokens: [],
      universeHash: "u",
      status: "posted",
      roundSig: "sig-round",
      outcomesSig: "sig-outcomes",
    });
    const home = await loadHome(repo, T + 3600 - 300, 50);
    expect(home.ledger.map((h) => h.t)).toEqual([T + 3600, T]);
    expect(home.ledger[1]).toMatchObject({
      status: "settled",
      sealSig: `sig-${T}`,
      roundSig: "sig-round",
      outcomesSig: "sig-outcomes",
    });
    expect(home.ledger[0]).toMatchObject({ roundSig: null, outcomesSig: null });
  });

  it("still lists the hours when the arena table is not there yet", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "settled", period.id);
    const noArena = {
      ...repo,
      getArenaRound: async () => {
        throw new Error('relation "arena_rounds" does not exist');
      },
    };
    const home = await loadHome(noArena, T + 300, 50);
    expect(home.ledger).toEqual([
      expect.objectContaining({ t: T, sealSig: `sig-${T}`, roundSig: null }),
    ]);
  });

  it("says whether the scores are official, a shakedown or sample data", async () => {
    const kinds = [];
    for (const [configHash, official] of [
      ["h", true],
      ["h2", false],
      ["sample-data", false],
    ] as const) {
      await repo.createPeriod({ configHash, official, startT: T });
      kinds.push((await loadHome(repo, T, 50)).period?.kind);
    }
    expect(kinds).toEqual(["official", "shakedown", "sample"]);
  });

  it("takes token names and images from the newest token info", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "committed", period.id);
    const tokA = (await loadHome(repo, T - 300, 50)).latestHour?.tokens.find(
      (x) => x.token === "tokA",
    );
    expect(tokA).toMatchObject({
      name: "Alpha Token",
      image: INFO.data.attributes.image.small,
      price: 0.00042,
      change1h: 3.5,
      change24h: -12.25,
    });
    const tokB = (await loadHome(repo, T - 300, 50)).latestHour?.tokens.find(
      (x) => x.token === "tokB",
    );
    expect(tokB?.image).toBeNull();
  });
});

describe("loadHour", () => {
  it("reveals nothing about the calls before settlement", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "committed", period.id);
    const view = await loadHour(repo, T);
    expect(view?.revealed).toBe(false);
    expect(view?.calls).toEqual([]);
    expect(JSON.stringify(view)).not.toContain("why ");
    expect(view?.batch).toMatchObject({ memoSig: `sig-${T}`, callCount: 12 });
    expect(view?.batchJson).toBe(JSON.stringify({ callCount: 12 }));
  });

  it("reveals calls with outcomes and Brier scores once settled", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "settled", period.id);
    const view = await loadHour(repo, T);
    expect(view?.revealed).toBe(true);
    const call = view?.calls.find((c) => c.variant === "flow+mem" && c.token === "tokA");
    expect(call).toMatchObject({ p: 0.6, y: 1, reason: "why flow+mem tokA" });
    expect(call?.brier).toBeCloseTo(0.16, 9);
  });

  it("still shows an hour whose CoinGecko bodies were pruned after 48 hours", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "settled", period.id);
    // An info row emptied by the older prune, which also emptied info bodies.
    await repo.insertSnapshots([
      {
        t: T,
        token: "tokB",
        kind: "info",
        path: "/onchain/networks/solana/tokens/tokB/info",
        fetchedAt: T - 900,
        status: 200,
        bodySha256: "h",
        body: "",
      },
    ]);
    await repo.pruneSnapshotBodies(T + 3600);
    const view = await loadHour(repo, T);
    expect(view?.tokens.map((x) => x.name)).toEqual(["Alpha Token", "BBB"]);
    expect(view?.tokens.find((x) => x.token === "tokA")?.price).toBe(0.00042);
    expect(view?.calls.length).toBe(12);
  });

  it("names the period the hour was sealed under, for /verify", async () => {
    const period = await repo.createPeriod({
      configHash: "ab".repeat(32),
      official: true,
      startT: T,
    });
    await hour(T, "committed", period.id);
    expect((await loadHour(repo, T))?.period).toEqual({ configHash: "ab".repeat(32), startT: T });
  });

  it("returns null for an hour that does not exist", async () => {
    expect(await loadHour(repo, T)).toBeNull();
  });
});

describe("loadHours", () => {
  it("lists missed and skipped hours with their reason", async () => {
    await repo.upsertBatch(T, { status: "pending" });
    await repo.upsertBatch(T, { status: "missed", error: "commit: deadline passed" });
    await repo.upsertBatch(T + 3600, { status: "pending" });
    await repo.upsertBatch(T + 3600, {
      status: "skipped",
      error: "universe: only 2 tokens passed",
    });
    const rows = await loadHours(repo, 10);
    expect(rows.map((r) => [r.t, r.status, r.reason])).toEqual([
      [T + 3600, "skipped", "universe: only 2 tokens passed"],
      [T, "missed", "commit: deadline passed"],
    ]);
  });
});

describe("loadHourPage", () => {
  it("serves the asked page of hours, newest first", async () => {
    for (let i = 0; i < 5; i++) await repo.upsertBatch(T + i * 3600, { status: "pending" });
    const second = await loadHourPage(repo, "2", 2);
    expect(second).toMatchObject({ page: 2, pages: 3, total: 5 });
    expect(second.hours.map((h) => h.t)).toEqual([T + 2 * 3600, T + 3600]);
  });

  it("sends a page past the end to the oldest hours", async () => {
    for (let i = 0; i < 5; i++) await repo.upsertBatch(T + i * 3600, { status: "pending" });
    const past = await loadHourPage(repo, "9", 2);
    expect(past.page).toBe(3);
    expect(past.hours.map((h) => h.t)).toEqual([T]);
  });
});

describe("loadAnalyst", () => {
  it("shows a memory variant's lessons and only revealed calls", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "settled", period.id);
    await hour(T + 3600, "committed", period.id);
    await repo.insertLesson({
      analyst: "flow",
      createdAt: new Date((T + 3960) * 1000),
      text: "spikes fade",
      hash: "x",
      sourceT: T,
    });
    const view = await loadAnalyst(repo, "flow+mem", 50);
    expect(view.lessons.map((l) => l.text)).toEqual(["spikes fade"]);
    expect(view.recentCalls.every((c) => c.t === T)).toBe(true);
    expect(view.score?.calls).toBe(2);
    expect(view.histogram.reduce((a, b) => a + b, 0)).toBe(50);
  });

  it("loads a variant and its twin from one scoreboard, with the calls' token logos", async () => {
    const period = await repo.createPeriod({ configHash: "h", official: true, startT: T });
    await hour(T, "settled", period.id);
    const [view, twin] = await loadAnalystPair(repo, "flow+mem", 50);
    expect(view.variant).toBe("flow+mem");
    expect(twin.variant).toBe("flow-mem");
    expect(twin.score?.variant).toBe("flow-mem");
    expect(view.tokens.find((x) => x.token === "tokA")?.image).toBe(
      "https://coin-images.coingecko.com/coins/images/1/small/a.png",
    );
  });
});
