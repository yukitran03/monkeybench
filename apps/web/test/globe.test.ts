import { describe, expect, it } from "vitest";
import { MONKEYS, grownCounts, lineY, monkeyCounts, sphere, toneAt, turn } from "../src/lib/globe";

describe("monkeyCounts", () => {
  it("splits the 1,000 monkeys into beaten, tied and the ones that beat the team", () => {
    // percentile = (worse + tied / 2) / 1000, as the program counts it
    expect(monkeyCounts({ percentile: 0.852, monkeysWorse: 850 })).toEqual({
      beaten: 850,
      tied: 4,
      lost: 146,
    });
    expect(monkeyCounts({ percentile: 0.991, monkeysWorse: 991 })).toEqual({
      beaten: 991,
      tied: 0,
      lost: 9,
    });
  });

  it("is null before the team's first scored call", () => {
    expect(monkeyCounts({ percentile: null, monkeysWorse: 0 })).toBeNull();
  });

  it("never goes outside 0..1,000, even on a rounding wobble", () => {
    const c = monkeyCounts({ percentile: 1.0000001, monkeysWorse: 1000 })!;
    expect(c.beaten + c.tied + c.lost).toBe(MONKEYS);
    expect(Math.min(c.beaten, c.tied, c.lost)).toBeGreaterThanOrEqual(0);
  });
});

describe("grownCounts", () => {
  const c = { beaten: 850, tied: 4, lost: 146 };

  it("starts with every monkey above the team and ends at the real counts", () => {
    expect(grownCounts(c, 0)).toEqual({ beaten: 0, tied: 0, lost: 1000 });
    expect(grownCounts(c, 1)).toEqual(c);
    expect(grownCounts(c, 0.5)).toEqual({ beaten: 425, tied: 2, lost: 573 });
    expect(grownCounts(c, 7)).toEqual(c);
  });
});

describe("sphere", () => {
  const pts = sphere(MONKEYS);

  it("puts one point per monkey on the unit sphere", () => {
    expect(pts.length).toBe(3 * MONKEYS);
    for (let i = 0; i < MONKEYS; i++) {
      const r = Math.hypot(pts[3 * i]!, pts[3 * i + 1]!, pts[3 * i + 2]!);
      expect(Math.abs(r - 1)).toBeLessThan(1e-5);
    }
  });

  it("runs from the top down, so a share of the points is a cap of the same share of the area", () => {
    for (let i = 1; i < MONKEYS; i++) expect(pts[3 * i + 1]!).toBeLessThan(pts[3 * (i - 1) + 1]!);
    expect(pts[1]!).toBeGreaterThan(0.99);
    expect(pts[3 * (MONKEYS - 1) + 1]!).toBeLessThan(-0.99);
  });
});

describe("toneAt and lineY", () => {
  const c = { beaten: 850, tied: 4, lost: 146 };

  it("puts the monkeys that beat the team on the top cap, the tied ones next, the beaten below", () => {
    expect(toneAt(0, c)).toBe("lost");
    expect(toneAt(145, c)).toBe("lost");
    expect(toneAt(146, c)).toBe("tied");
    expect(toneAt(149, c)).toBe("tied");
    expect(toneAt(150, c)).toBe("beaten");
    expect(toneAt(999, c)).toBe("beaten");
    const n = { lost: 0, tied: 0, beaten: 0 };
    for (let i = 0; i < MONKEYS; i++) n[toneAt(i, c)]++;
    expect(n).toEqual(c);
  });

  it("draws the team's line between the monkeys that beat it and those it beat", () => {
    expect(lineY(c)).toBeCloseTo(1 - (2 * 148) / MONKEYS, 10);
    expect(lineY({ beaten: 1000, tied: 0, lost: 0 })).toBe(1);
    expect(lineY({ beaten: 0, tied: 0, lost: 1000 })).toBe(-1);
  });
});

describe("turn", () => {
  it("leaves a point alone with no yaw and no pitch", () => {
    expect(turn(0.6, 0.8, 0, 0, 0)).toEqual([0.6, 0.8, 0]);
  });

  it("spins about the vertical axis and keeps the length", () => {
    const [x, y, z] = turn(1, 0, 0, Math.PI / 2, 0);
    expect(x).toBeCloseTo(0, 10);
    expect(y).toBeCloseTo(0, 10);
    expect(Math.abs(z)).toBeCloseTo(1, 10);
    const p = turn(0.3, -0.5, 0.81, 1.1, -0.4);
    expect(Math.hypot(...p)).toBeCloseTo(Math.hypot(0.3, -0.5, 0.81), 10);
  });

  it("leans the top towards the viewer with a negative pitch", () => {
    const [, , z] = turn(0, 1, 0, 0, -0.4);
    expect(z).toBeGreaterThan(0);
  });
});
