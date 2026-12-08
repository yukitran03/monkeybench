import { describe, expect, it } from "vitest";
import {
  DEMO,
  beatenBy,
  demoCost,
  gridOrder,
  monkeyTotals,
  teamTotal,
} from "../src/lib/method-demo";

describe("method demo", () => {
  it("scores the example hour with the real Brier: (P − Y)² summed", () => {
    const expected = DEMO.tokens.reduce((s, t) => s + (t.p - t.y) ** 2, 0);
    expect(teamTotal()).toBeCloseTo(expected, 12);
  });

  it("runs the monkeys on the team's own calls, the same every time", () => {
    const a = monkeyTotals(200);
    expect(a).toHaveLength(200);
    expect(monkeyTotals(200)).toEqual(a);
    // A monkey only shuffles: it keeps the team's confidence, so its total stays in range.
    for (const m of a) expect(m).toBeGreaterThanOrEqual(teamTotal() - 1e-12);
    // Each monkey shuffles its own way.
    expect(new Set(a.map((x) => x.toFixed(6))).size).toBeGreaterThan(3);
  });

  it("counts monkeys beaten, ties half", () => {
    expect(beatenBy(0.5, [0.4, 0.5, 0.6, 0.7])).toBe(2.5);
  });

  it("uses the pre-registered cost: max(0.5%, 2×0.25% + 2×(2×$100 / reserve))", () => {
    expect(demoCost(50_000)).toBeCloseTo(0.013, 12);
    expect(demoCost(10_000_000)).toBeCloseTo(0.00504, 12);
  });

  it("lights the grid's monkeys in a fixed shuffled order", () => {
    const order = gridOrder(1000);
    expect(new Set(order).size).toBe(1000);
    expect(gridOrder(1000)).toEqual(order);
    expect(order.slice(0, 5)).not.toEqual([0, 1, 2, 3, 4]);
  });
});
