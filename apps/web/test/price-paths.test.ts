import { describe, expect, it } from "vitest";
import { CHART_HI, CHART_LO, VOID_GAP, minutePath, upOrNotCases } from "../src/lib/price-paths";

describe("minutePath", () => {
  it("starts at the entry, ends exactly where asked, and is the same every time", () => {
    const a = minutePath(11, 0.024, 0.0042);
    expect(a).toHaveLength(61);
    expect(a[0]).toBe(0);
    expect(a[60]).toBeCloseTo(0.024, 12);
    expect(minutePath(11, 0.024, 0.0042)).toEqual(a);
  });

  it("moves like a long-tail token: minute moves of a few tenths of a percent", () => {
    const a = minutePath(11, 0.024, 0.0042);
    const moves = a.slice(1).map((r, k) => Math.abs(r - a[k]!));
    const mean = moves.reduce((s, m) => s + m, 0) / moves.length;
    expect(mean).toBeGreaterThan(0.001);
    expect(mean).toBeLessThan(0.008);
  });
});

describe("upOrNotCases, settled by the real settleCall", () => {
  const [up, short, quiet] = upOrNotCases();

  it("uses the pre-registered cost for a $50,000 pool: 1.3%", () => {
    expect(up!.c).toBeCloseTo(0.013, 12);
  });

  it("Up ends above entry + c, so y = 1", () => {
    expect(up!.settlement.void).toBe(false);
    expect(up!.settlement.ret!).toBeGreaterThan(up!.c);
    expect(up!.settlement.y).toBe(1);
  });

  it("Not enough ends above the entry but inside c, so y = 0, after time above c", () => {
    expect(Math.max(...(short!.returns as number[]))).toBeGreaterThan(short!.c);
    expect(short!.settlement.ret!).toBeGreaterThan(0);
    expect(short!.settlement.ret!).toBeLessThan(short!.c);
    expect(short!.settlement.y).toBe(0);
  });

  it("Void has 10 or more minutes without a candle, so it is not scored", () => {
    const gap = VOID_GAP[1] - VOID_GAP[0] + 1;
    expect(gap).toBeGreaterThanOrEqual(10);
    expect(quiet!.returns.filter((r) => r === null)).toHaveLength(gap);
    expect(quiet!.settlement).toMatchObject({ void: true, reason: "gaps", y: null });
  });

  it("keeps every path inside the charts' shared range", () => {
    for (const c of [up!, short!, quiet!])
      for (const r of c.returns)
        if (r !== null) {
          expect(r).toBeGreaterThan(CHART_LO);
          expect(r).toBeLessThan(CHART_HI);
        }
  });
});
