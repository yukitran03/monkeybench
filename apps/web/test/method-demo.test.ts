import { entryCommitment } from "@monkeybench/chain";
import { address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  DEMO,
  beatenBy,
  demoCost,
  demoSeal,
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

describe("demoSeal", () => {
  it("lays out the very bytes the program hashes, in order", () => {
    const seal = demoSeal();
    expect(seal.parts.map((p) => p.key)).toEqual(["tag", "t", "entrant", "n", "calls", "salt"]);
    expect(seal.parts.map((p) => p.size)).toEqual([12, 8, 32, 1, 2 * DEMO.tokens.length, 32]);
    expect(seal.parts.every((p) => p.hex.length === 2 * p.size)).toBe(true);
  });

  it("hashes to the commitment the chain package computes", () => {
    const seal = demoSeal();
    expect(seal.commitment).toMatch(/^[0-9a-f]{64}$/);
    expect(seal.commitment).toBe(
      entryCommitment({
        t: seal.t,
        entrant: address(seal.entrant),
        ps: seal.ps,
        saltHex: seal.parts.find((p) => p.key === "salt")!.hex,
      }),
    );
  });

  it("seals the demo hour's own calls, in basis points", () => {
    expect(demoSeal().ps).toEqual(DEMO.tokens.map((t) => Math.round(t.p * 10_000)));
  });
});
