import {
  emptyCard,
  monkeySeed,
  scoreHour,
  upMask,
  type EntryAccount,
  type OutcomesAccount,
  type ScorecardAccount,
} from "@monkeybench/chain";
import type { Address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { createCache } from "../src/lib/cache";
import {
  agentCard,
  cachedReader,
  lastHour,
  leaderboard,
  pileOf,
  toJson,
  type ArenaReader,
} from "../src/lib/arena";

const T = 1_796_623_200;
const PERIOD = "PeriodAddr";
const a = (s: string) => s as Address;

const outcomes: OutcomesAccount = {
  t: T,
  n: 3,
  entry: [1, 2, 0],
  exit: [1.02, 1.99, 0],
  voidMask: 0b100,
  upMask: upMask({
    entry: [1, 2, 0],
    exit: [1.02, 1.99, 0],
    cost: [0.005, 0.005, 0.005],
    voidMask: 0b100,
  }),
  candlesHash: "ab".repeat(32),
  postedAt: T + 3660,
};
const ps = [7000, 3000, 5000];
const hour = scoreHour({
  ps,
  upMask: outcomes.upMask,
  voidMask: outcomes.voidMask,
  seedHex: monkeySeed(outcomes),
});

function card(entrant: string, over: Partial<ScorecardAccount>): ScorecardAccount {
  return { ...emptyCard(), entrant: a(entrant), period: a(PERIOD), ...over };
}

const entry: EntryAccount = {
  seal: a("SealAddr"),
  entrant: a("EntA"),
  period: a(PERIOD),
  t: T,
  n: 3,
  ps,
  forfeited: false,
  scored: hour.scored,
  brierHour: Number(hour.brier),
  monkeysWorseHour: hour.monkeyHour.filter((m) => m > hour.brier).length,
  monkeysTiedHour: hour.monkeyHour.filter((m) => m === hour.brier).length,
  at: T + 3700,
};

function reader(over: Partial<ArenaReader> = {}): ArenaReader {
  return {
    scorecards: async () => [
      card("EntA", {
        hours: 2,
        calls: 6,
        brierSum: 120_000_000n,
        monkeysWorse: 900,
        monkeysTied: 0,
        firstT: T,
        lastT: T + 3600,
      }),
      card("EntB", {
        hours: 4,
        calls: 12,
        brierSum: 360_000_000n,
        monkeysWorse: 400,
        monkeysTied: 20,
        missedHours: 1,
        missedCalls: 3,
        firstT: T,
        lastT: T + 3 * 3600,
      }),
      card("EntC", {
        hours: 1,
        calls: 3,
        brierSum: 30_000_000n,
        monkeysWorse: 900,
        monkeysTied: 0,
        firstT: T,
        lastT: T,
      }),
    ],
    entrants: async () => [
      { address: "EntA", authority: "WalletA", name: "mb-flow+mem" },
      { address: "EntB", authority: "WalletB", name: "outside-bot" },
      { address: "EntC", authority: "WalletC", name: "example-momentum" },
    ],
    entries: async () => [entry],
    periodEntries: async () => [
      entry,
      { ...entry, entrant: a("EntB"), t: T + 3600, monkeysWorseHour: 120, scored: 3 },
      { ...entry, entrant: a("EntA"), t: T + 3600, monkeysWorseHour: 910, scored: 2 },
      {
        ...entry,
        entrant: a("EntC"),
        t: T + 3600,
        forfeited: true,
        scored: 2,
        monkeysWorseHour: 0,
      },
    ],
    outcomesMany: async (ts) => new Map(ts.map((t) => [t, outcomes])),
    roundTimes: async () => Array.from({ length: 10 }, (_, i) => T + 3600 * i),
    house: new Set(["WalletA"]),
    ...over,
  };
}

describe("leaderboard", () => {
  it("ranks by percentile, then by hours, and marks house teams", async () => {
    const rows = await leaderboard(reader(), PERIOD, T + 4 * 3600 + 3900);
    expect(rows.map((r) => [r.name, r.house])).toEqual([
      ["mb-flow+mem", true],
      ["example-momentum", false],
      ["outside-bot", false],
    ]);
    expect(rows[0]).toMatchObject({ wallet: "WalletA", hours: 2, calls: 6, percentile: 0.9 });
    expect(rows[0]!.brier).toBeCloseTo(0.2, 12);
    expect(rows[2]!.brier).toBeCloseTo((3.6 + 3) / 15, 12);
  });

  it("puts teams with a verdict first, then teams too early to judge, then incomplete ones", async () => {
    const cards = await reader().scorecards(PERIOD);
    const rated = card("EntD", {
      hours: 30,
      calls: 90,
      brierSum: 1_800_000_000n,
      monkeysWorse: 600,
      firstT: T,
      lastT: T + 3600,
    });
    const rows = await leaderboard(
      reader({
        scorecards: async () => [...cards, rated],
        entrants: async () => [
          ...(await reader().entrants()),
          { address: "EntD", authority: "WalletD", name: "steady" },
        ],
      }),
      PERIOD,
      T + 4 * 3600 + 3900,
    );
    expect(rows.map((r) => [r.name, r.verdict.kind])).toEqual([
      ["steady", "luck"],
      ["mb-flow+mem", "early"],
      ["example-momentum", "early"],
      ["outside-bot", "incomplete"],
    ]);
  });

  it("marks a team house by its wallet, not by an mb- name anyone can register", async () => {
    const rows = await leaderboard(
      reader({
        entrants: async () => [
          { address: "EntA", authority: "WalletA", name: "mb-flow+mem" },
          { address: "EntB", authority: "WalletB", name: "mb-safety+mem" },
          { address: "EntC", authority: "WalletC", name: "example-momentum" },
        ],
      }),
      PERIOD,
      T + 4 * 3600 + 3900,
    );
    expect(rows.find((r) => r.wallet === "WalletB")?.house).toBe(false);
    expect(rows.find((r) => r.wallet === "WalletA")?.house).toBe(true);
  });

  it("measures coverage as hours entered over the rounds since the team's first hour", async () => {
    const rows = await leaderboard(reader(), PERIOD, T + 4 * 3600 + 3900);
    const bot = rows.find((r) => r.name === "outside-bot")!;
    // 4 scored + 1 missed hours, over the 5 rounds from T to T+4h.
    expect(bot.coverage).toBeCloseTo(1, 12);
    const flow = rows.find((r) => r.name === "mb-flow+mem")!;
    expect(flow.coverage).toBeCloseTo(2 / 5, 12);
  });
});

describe("agentCard", () => {
  it("rechecks each hour against the posted outcomes", async () => {
    const view = await agentCard(reader(), "WalletA", PERIOD, T + 2 * 3600);
    expect(view?.row.name).toBe("mb-flow+mem");
    expect(view?.hours).toEqual([
      expect.objectContaining({ t: T, ps, scored: 2, forfeited: false, recheck: "ok" }),
    ]);
  });

  it("flags an hour whose outcomes no longer give the recorded score", async () => {
    const tampered = { ...outcomes, upMask: outcomes.upMask ^ 0b10 };
    const view = await agentCard(
      reader({ outcomesMany: async (ts) => new Map(ts.map((t) => [t, tampered])) }),
      "WalletA",
      PERIOD,
      T,
    );
    expect(view?.hours[0]?.recheck).toBe("mismatch");
  });

  it("is null for a wallet with no team", async () => {
    expect(await agentCard(reader(), "Nobody", PERIOD, T)).toBeNull();
  });
});

describe("reads", () => {
  it("fetch the round list once per board and all of a team's outcomes in one go", async () => {
    let rounds = 0;
    let outcomeCalls = 0;
    const counting = reader({
      roundTimes: async () => {
        rounds++;
        return [T, T + 3600];
      },
      outcomesMany: async (ts) => {
        outcomeCalls++;
        return new Map(ts.map((t) => [t, outcomes]));
      },
      entries: async () => [entry, { ...entry, t: T + 3600 }],
    });
    await leaderboard(counting, PERIOD, T + 4 * 3600 + 3900);
    expect(rounds).toBe(1);
    await agentCard(counting, "WalletA", PERIOD, T + 2 * 3600);
    expect(outcomeCalls).toBe(1);
  });
});

describe("cachedReader", () => {
  it("reads each kind of account once for every page that needs it, within the ttl", async () => {
    const calls: string[] = [];
    const counting = reader({
      entrants: async () => (calls.push("entrants"), reader().entrants()),
      periodEntries: async (p) => (calls.push(`periodEntries:${p}`), reader().periodEntries(p)),
      scorecards: async (p) => (calls.push(`scorecards:${p}`), reader().scorecards(p)),
      roundTimes: async () => (calls.push("roundTimes"), reader().roundTimes()),
      entries: async (e) => (calls.push(`entries:${e}`), reader().entries(e)),
    });
    let now = 0;
    const { cached } = createCache({ max: 50, now: () => now });
    const shared = cachedReader(counting, 60_000, cached);
    await leaderboard(shared, PERIOD, T + 4 * 3600 + 3900);
    await lastHour(shared, PERIOD);
    await agentCard(shared, "WalletA", PERIOD, T + 2 * 3600);
    await agentCard(shared, "WalletB", PERIOD, T + 2 * 3600);
    await shared.periodEntries(PERIOD);
    await shared.entrants();
    expect(calls.sort()).toEqual([
      "entrants",
      "entries:EntA",
      "entries:EntB",
      `periodEntries:${PERIOD}`,
      "roundTimes",
      `scorecards:${PERIOD}`,
    ]);
    now = 61_000;
    await shared.entrants();
    expect(calls.filter((c) => c === "entrants")).toHaveLength(2);
  });

  it("reads a team's hours fresh once expired, so its page never pairs a new scorecard with old hours", async () => {
    let now = 0;
    let version = 1;
    const base = reader({
      entries: async () => [{ ...entry, scored: version }],
      entrants: async () => [{ address: "EntA", authority: "WalletA", name: `v${version}` }],
    });
    const { cached } = createCache({ max: 50, now: () => now, staleMs: 600_000 });
    const shared = cachedReader(base, 60_000, cached);
    await shared.entries("EntA");
    await shared.entrants();
    version = 2;
    now = 61_000;
    expect((await shared.entries("EntA"))[0]?.scored).toBe(2);
    // Other reads still answer at once from the last value while they reload.
    expect((await shared.entrants())[0]?.name).toBe("v1");
  });

  it("passes the house wallets and the outcomes reads straight through", async () => {
    const base = reader();
    const { cached } = createCache({ max: 50 });
    const shared = cachedReader(base, 60_000, cached);
    expect(shared.house).toBe(base.house);
    expect((await shared.outcomesMany([T])).get(T)).toBe(outcomes);
  });
});

describe("lastHour", () => {
  it("shows each team's result in the newest revealed hour, best first, forfeits last", async () => {
    const last = await lastHour(reader(), PERIOD);
    expect(last?.t).toBe(T + 3600);
    expect(last?.results.map((r) => [r.name, r.monkeysWorse, r.forfeited])).toEqual([
      ["mb-flow+mem", 910, false],
      ["outside-bot", 120, false],
      ["example-momentum", 0, true],
    ]);
  });

  it("is null before any hour is revealed", async () => {
    expect(await lastHour(reader({ periodEntries: async () => [] }), PERIOD)).toBeNull();
  });
});

describe("toJson", () => {
  it("writes bigints as strings", () => {
    expect(JSON.parse(toJson({ a: 1n, b: [2n] }))).toEqual({ a: "1", b: ["2"] });
  });
});

describe("pileOf", () => {
  const totals = (f: (m: number) => number) => Array.from({ length: 1000 }, (_, m) => BigInt(f(m)));

  it("bins all 1,000 monkey totals and puts the team on the same scale", () => {
    const pile = pileOf(
      { monkeyTotals: totals((m) => 200_000_000 + m * 100_000), brierSum: 150_000_000n, calls: 10 },
      10,
    )!;
    expect(pile.counts).toHaveLength(10);
    expect(pile.counts.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(pile.at).toBe(0);
    expect(pile.lo).toBeCloseTo(0.15);
    expect(pile.hi).toBeCloseTo((200_000_000 + 999 * 100_000) / 10 / 1e8);
  });

  it("puts a team in the middle of its monkeys when it beats half of them", () => {
    const pile = pileOf({ monkeyTotals: totals((m) => m), brierSum: 499n, calls: 1 }, 10)!;
    expect(pile.at).toBeCloseTo(0.5, 2);
  });

  it("piles every monkey in the middle when all score alike", () => {
    const pile = pileOf({ monkeyTotals: totals(() => 7), brierSum: 7n, calls: 1 }, 5)!;
    expect(pile.counts).toEqual([0, 0, 1000, 0, 0]);
    expect(pile.at).toBe(0.5);
  });

  it("has nothing to draw before the first scored call", () => {
    expect(pileOf({ monkeyTotals: totals(() => 0), brierSum: 0n, calls: 0 })).toBeNull();
  });
});
