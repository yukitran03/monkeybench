import { createHash } from "node:crypto";
import { seededRandom } from "@monkeybench/core";
import { address, getAddressEncoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  applyForfeit,
  applyReveal,
  cardView,
  emptyCard,
  entryCommitment,
  monkeySeed,
  monkeyShuffles,
  scoreHour,
  upMask,
  type Card,
  type HourScore,
} from "../src/arena";
import vector from "./arena-vector.json";

const sha = (...parts: Buffer[]) => createHash("sha256").update(Buffer.concat(parts)).digest("hex");
const i64le = (n: number) => {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(BigInt(n));
  return b;
};
const f64le = (xs: readonly number[]) => {
  const b = Buffer.alloc(8 * xs.length);
  xs.forEach((x, i) => b.writeDoubleLE(x, 8 * i));
  return b;
};
const u16le = (xs: readonly number[]) => {
  const b = Buffer.alloc(2 * xs.length);
  xs.forEach((x, i) => b.writeUInt16LE(x, 2 * i));
  return b;
};

const first = vector.first;
const second = vector.second;
const entrant = address(first.entrant);

/** An independent re-implementation: core's PRNG and permute's swap rule, one stream for all. */
function bruteForce(ps: number[], up: number, voidMask: number, seedHex: string) {
  const idx = ps.map((_, i) => i).filter((i) => ((voidMask >> i) & 1) === 0);
  const P = idx.map((i) => ps[i]!);
  const Y = idx.map((i) => (((up >> i) & 1) === 1 ? 10_000 : 0));
  const brier = P.reduce((s, p, k) => s + (p - Y[k]!) ** 2, 0);
  const random = seededRandom(seedHex);
  const monkeys: number[] = [];
  for (let m = 0; m < 1000; m++) {
    const order = P.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    monkeys.push(order.reduce((s, o, k) => s + (P[o]! - Y[k]!) ** 2, 0));
  }
  return { scored: P.length, brier, monkeys };
}

function hourOf(h: typeof first | typeof second): HourScore {
  const up = upMask({ entry: h.entry, exit: h.exit, cost: h.cost, voidMask: h.voidMask });
  const seedHex = monkeySeed({ t: h.t, entry: h.entry, exit: h.exit, voidMask: h.voidMask });
  return scoreHour({ ps: h.ps, upMask: up, voidMask: h.voidMask, seedHex });
}

describe("entryCommitment", () => {
  it("hashes tag ‖ t ‖ entrant ‖ n ‖ ps ‖ salt", () => {
    const expected = sha(
      Buffer.from("mb1:entry:v1"),
      i64le(first.t),
      Buffer.from(getAddressEncoder().encode(entrant)),
      Buffer.from([first.ps.length]),
      u16le(first.ps),
      Buffer.alloc(32, 7),
    );
    expect(entryCommitment({ t: first.t, entrant, ps: first.ps, saltHex: first.saltHex })).toBe(
      expected,
    );
  });

  it("rejects bad probabilities, counts and salts", () => {
    const ok = { t: first.t, entrant, ps: [5000], saltHex: first.saltHex };
    expect(() => entryCommitment({ ...ok, ps: [10_001] })).toThrow();
    expect(() => entryCommitment({ ...ok, ps: [0.5] })).toThrow();
    expect(() => entryCommitment({ ...ok, ps: [] })).toThrow();
    expect(() => entryCommitment({ ...ok, ps: Array(11).fill(1) })).toThrow();
    expect(() => entryCommitment({ ...ok, saltHex: "07" })).toThrow();
  });
});

describe("upMask", () => {
  it("follows settleCall, including ret == c", () => {
    expect(first.cost[4]).toBe(2.01 / 2 - 1);
    expect(
      upMask({ entry: first.entry, exit: first.exit, cost: first.cost, voidMask: first.voidMask }),
    ).toBe(0b00001);
    expect(
      upMask({
        entry: second.entry,
        exit: second.exit,
        cost: second.cost,
        voidMask: second.voidMask,
      }),
    ).toBe(0b1010010011);
  });

  it("rejects a void token with a price, or a live token priced ≤ 0 or non-finite", () => {
    const base = { entry: [1, 0], exit: [1.1, 0], cost: [0.005, 0.005], voidMask: 0b10 };
    expect(() => upMask({ ...base, exit: [1.1, 1] })).toThrow();
    expect(() => upMask({ ...base, entry: [0, 0] })).toThrow();
    expect(() => upMask({ ...base, exit: [Number.NaN, 0] })).toThrow();
    expect(() => upMask({ ...base, entry: [-1, 0] })).toThrow();
    expect(() => upMask({ ...base, voidMask: 0b110 })).toThrow();
  });

  it("refuses −0 for a void token, which would give the operator a second seed to choose", () => {
    const base = { entry: [1, 0], exit: [1.1, 0], cost: [0.005, 0.005], voidMask: 0b10 };
    expect(() => upMask({ ...base, entry: [1, -0] })).toThrow();
    expect(() => upMask({ ...base, exit: [1.1, -0] })).toThrow();
    expect(() => upMask(base)).not.toThrow();
  });
});

describe("monkeySeed", () => {
  it("hashes tag ‖ t ‖ n ‖ entry ‖ exit ‖ voidMask", () => {
    const expected = sha(
      Buffer.from("mb1:monkeys:v1"),
      i64le(first.t),
      Buffer.from([first.entry.length]),
      f64le(first.entry),
      f64le(first.exit),
      u16le([first.voidMask]),
    );
    expect(
      monkeySeed({ t: first.t, entry: first.entry, exit: first.exit, voidMask: first.voidMask }),
    ).toBe(expected);
  });
});

describe("scoreHour", () => {
  it("matches a brute-force re-implementation", () => {
    for (const h of [first, second]) {
      const up = upMask({ entry: h.entry, exit: h.exit, cost: h.cost, voidMask: h.voidMask });
      const seedHex = monkeySeed({ t: h.t, entry: h.entry, exit: h.exit, voidMask: h.voidMask });
      const got = scoreHour({ ps: h.ps, upMask: up, voidMask: h.voidMask, seedHex });
      const want = bruteForce(h.ps, up, h.voidMask, seedHex);
      expect(got.scored).toBe(want.scored);
      expect(got.brier).toBe(BigInt(want.brier));
      expect(got.monkeyHour).toEqual(want.monkeys.map(BigInt));
    }
  });

  it("gives every monkey the agent's own score when one token is scored", () => {
    const hour = scoreHour({
      ps: [7000, 1000],
      upMask: 0b01,
      voidMask: 0b10,
      seedHex: "ab".repeat(32),
    });
    expect(hour.scored).toBe(1);
    expect(hour.brier).toBe(9_000_000n);
    expect(new Set(hour.monkeyHour)).toEqual(new Set([9_000_000n]));
  });

  it("has a monkey mean close to the closed form", () => {
    const hour = hourOf(second);
    const up = 0b1010010011;
    const idx = second.ps.map((_, i) => i).filter((i) => i !== 5);
    const P = idx.map((i) => second.ps[i]!);
    const k = idx.filter((i) => ((up >> i) & 1) === 1).length;
    const n = P.length;
    const sumP = P.reduce((a, b) => a + b, 0);
    const sumP2 = P.reduce((a, b) => a + b * b, 0);
    const closed = sumP2 - (2 * 1e4 * k * sumP) / n + k * 1e8;
    const mean = hour.monkeyHour.reduce((a, b) => a + Number(b), 0) / 1000;
    expect(Math.abs(mean - closed) / closed).toBeLessThan(0.02);
  });
});

describe("scorecard", () => {
  it("keeps first_t and last_t as min and max for out-of-order hours", () => {
    const a = hourOf(first);
    const b = hourOf(second);
    const inOrder = applyReveal(applyReveal(emptyCard(), first.t, a), second.t, b);
    const reversed = applyReveal(applyReveal(emptyCard(), second.t, b), first.t, a);
    expect(reversed.firstT).toBe(first.t);
    expect(reversed.lastT).toBe(second.t);
    expect(reversed).toEqual(inOrder);
  });

  it("changes nothing for an hour with no scored token, but returns a new card", () => {
    const card = emptyCard();
    const next = applyReveal(card, first.t, {
      scored: 0,
      brier: 0n,
      monkeyHour: Array(1000).fill(0n),
    });
    expect(next).not.toBe(card);
    expect(next).toEqual(card);
  });

  it("forfeit adds missed calls, and a missed hour only when something was scorable", () => {
    expect(applyForfeit(emptyCard(), 4)).toMatchObject({ missedHours: 1, missedCalls: 4 });
    expect(applyForfeit(emptyCard(), 0)).toMatchObject({ missedHours: 0, missedCalls: 0 });
  });

  it("shows Brier with missed calls as 1 and the percentile against the monkeys", () => {
    const card: Card = {
      ...emptyCard(),
      brierSum: 50_000_000n,
      calls: 2,
      hours: 1,
      missedCalls: 2,
      missedHours: 1,
      monkeysWorse: 600,
      monkeysTied: 10,
    };
    expect(cardView(card).brier).toBeCloseTo((0.5 + 2) / 4, 12);
    expect(cardView(card).percentile).toBeCloseTo(0.605, 12);
    expect(cardView(emptyCard())).toEqual({ brier: null, percentile: null });
  });
});

describe("golden vector", () => {
  it("matches the recorded outputs, which the Rust tests repeat", () => {
    const a = hourOf(first);
    const b = hourOf(second);
    const card = applyReveal(applyReveal(emptyCard(), first.t, a), second.t, b);
    expect({
      commitment: entryCommitment({ t: first.t, entrant, ps: first.ps, saltHex: first.saltHex }),
      seed: monkeySeed({
        t: first.t,
        entry: first.entry,
        exit: first.exit,
        voidMask: first.voidMask,
      }),
      seed2: monkeySeed({
        t: second.t,
        entry: second.entry,
        exit: second.exit,
        voidMask: second.voidMask,
      }),
      scored: a.scored,
      brier: a.brier.toString(),
      monkeyHour: a.monkeyHour.slice(0, 3).map(String),
      worseFirst: applyReveal(emptyCard(), first.t, a).monkeysWorse,
      tiedFirst: applyReveal(emptyCard(), first.t, a).monkeysTied,
      card: {
        brierSum: card.brierSum.toString(),
        calls: card.calls,
        hours: card.hours,
        monkeysWorse: card.monkeysWorse,
        monkeysTied: card.monkeysTied,
        totals: card.monkeyTotals.slice(0, 3).map(String),
      },
    }).toEqual(vector.expected);
  });
});

describe("monkeyShuffles", () => {
  it("gives the first monkeys' shuffles from the same stream the program scores", () => {
    const ps = [7000, 1000, 4200, 8800, 300, 6100];
    const voidMask = 0b000100;
    const seedHex = "5c".repeat(32);
    const upMask = 0b101001;
    const hour = scoreHour({ ps, upMask, voidMask, seedHex });
    const shuffles = monkeyShuffles({ ps, voidMask, seedHex }, 24);
    expect(shuffles).toHaveLength(24);
    const Y = [1, 0, 1, 0, 1].map((u) => u * 10_000); // scored tokens: 0, 1, 3, 4, 5
    const scoredUp = [0, 1, 3, 4, 5].map((i) => ((upMask >> i) & 1) * 10_000);
    expect(scoredUp.length).toBe(Y.length);
    shuffles.forEach((perm, m) => {
      expect([...perm].sort((a, b) => a - b)).toEqual(
        [7000, 1000, 8800, 300, 6100].sort((a, b) => a - b),
      );
      expect(BigInt(perm.reduce((sum, p, k) => sum + (p - scoredUp[k]!) ** 2, 0))).toBe(
        hour.monkeyHour[m],
      );
    });
  });
});
