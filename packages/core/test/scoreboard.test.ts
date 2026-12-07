import { describe, expect, it } from "vitest";
import {
  computeScoreboard,
  monkeyCumulativeBriers,
  sharedMonkeyBriers,
  type ScoreRow,
} from "../src/index";

/** Synthetic hours: the memory variants see the outcome (p = y ± 0.1), their twins say 0.5. */
function synthetic(batches: number, tokens: number): ScoreRow[] {
  const rows: ScoreRow[] = [];
  for (let b = 0; b < batches; b++) {
    const t = 1_796_623_200 + b * 3600;
    for (let k = 0; k < tokens; k++) {
      const y = ((b * 7 + k * 3) % 5 === 0 ? 1 : 0) as 0 | 1;
      for (const analyst of ["flow", "safety", "momentum"] as const) {
        const base = {
          t,
          memoSig: `sig-${b}`,
          analyst,
          token: `tok${k}`,
          y,
          void: false,
          missed: false,
        };
        rows.push({ ...base, variant: `${analyst}+mem`, memory: true, p: y === 1 ? 0.9 : 0.1 });
        rows.push({ ...base, variant: `${analyst}-mem`, memory: false, p: 0.5 });
      }
    }
  }
  return rows;
}

describe("sharedMonkeyBriers", () => {
  it("matches monkeyCumulativeBriers for each variant", () => {
    const batches = [
      { memoSig: "s1", y: [1, 0, 0] as (0 | 1)[], ps: { a: [0.9, 0.2, 0.4], b: [0.5, 0.5, 0.6] } },
      { memoSig: "s2", y: [0, 1] as (0 | 1)[], ps: { a: [0.3, 0.7], b: [0.1, 0.8] } },
    ];
    const shared = sharedMonkeyBriers(batches, 40);
    for (const v of ["a", "b"] as const) {
      const single = monkeyCumulativeBriers(
        batches.map((b) => ({
          memoSig: b.memoSig,
          calls: b.ps[v].map((p, i) => ({ p, y: b.y[i]! })),
        })),
        40,
      );
      expect(shared[v]!.map((x) => x.toFixed(12))).toEqual(single.map((x) => x.toFixed(12)));
    }
  });
});

describe("computeScoreboard", () => {
  it("finds that memory helps when the memory variant knows the outcome", () => {
    const board = computeScoreboard(synthetic(20, 5), 200);
    expect(board.pooled.deltaBrier).toBeLessThan(0);
    expect(board.pooled.ci?.hi).toBeLessThan(0);
    expect(board.pooled.pairs).toBe(20 * 5 * 3);
    expect(board.pooled.batches).toBe(20);
    const flowMem = board.variants.find((v) => v.variant === "flow+mem")!;
    expect(flowMem.brier).toBeCloseTo(0.01, 9);
    expect(flowMem.monkeyPercentile).toBeGreaterThan(0.9);
  });

  it("scores a missed variant as Brier 1 but leaves its pairs out of ΔBrier", () => {
    const rows = synthetic(4, 3).map((r) =>
      r.t === 1_796_623_200 && r.variant === "flow+mem" ? { ...r, p: null, missed: true } : r,
    );
    const board = computeScoreboard(rows, 50);
    const flowMem = board.variants.find((v) => v.variant === "flow+mem")!;
    expect(flowMem.missed).toBe(3);
    expect(flowMem.brier).toBeCloseTo((3 * 1 + 9 * 0.01) / 12, 9);
    expect(board.pooled.pairs).toBe(4 * 3 * 3 - 3);
  });

  it("gives the Brier of the calls made, the number its monkeys are compared with", () => {
    const rows = synthetic(4, 3).map((r) =>
      r.t === 1_796_623_200 && r.variant === "flow+mem" ? { ...r, p: null, missed: true } : r,
    );
    const board = computeScoreboard(rows, 50);
    const flowMem = board.variants.find((v) => v.variant === "flow+mem")!;
    expect(flowMem.madeBrier).toBeCloseTo(0.01, 9);
    const worse = board.monkeys["flow+mem"]!.filter((m) => m > flowMem.madeBrier!).length;
    expect(flowMem.monkeyPercentile).toBeCloseTo(worse / 50, 1);
  });

  it("leaves void tokens out everywhere", () => {
    const rows = synthetic(3, 4).map((r) =>
      r.token === "tok0" ? { ...r, y: null, void: true } : r,
    );
    const board = computeScoreboard(rows, 50);
    expect(board.pooled.pairs).toBe(3 * 3 * 3);
    expect(board.variants.find((v) => v.variant === "safety-mem")).toMatchObject({
      calls: 9,
      voided: 3,
    });
  });

  it("returns each variant's monkey Briers", () => {
    const board = computeScoreboard(synthetic(5, 4), 120);
    expect(board.monkeys["flow+mem"]).toHaveLength(120);
    expect(Object.keys(board.monkeys).sort()).toEqual(board.variants.map((v) => v.variant).sort());
  });

  it("is deterministic", () => {
    const rows = synthetic(6, 4);
    expect(computeScoreboard(rows, 100)).toEqual(computeScoreboard(rows, 100));
  });

  it("scores 130 hours of 60 calls with 1,000 monkeys in under 2 seconds", () => {
    const rows = synthetic(130, 10);
    const started = performance.now();
    computeScoreboard(rows, 1000);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
