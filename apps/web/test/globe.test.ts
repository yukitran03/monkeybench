import { describe, expect, it } from "vitest";
import {
  MONKEYS,
  grownCounts,
  lineY,
  monkeyCounts,
  ringArcs,
  sphere,
  toneAt,
  turn,
} from "../src/lib/globe";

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

describe("ringArcs", () => {
  const YAW = 0.6;
  const PITCH = -0.38;
  // Depth of the ring point at angle a, through the same turn the globe uses.
  const depth = (y: number, a: number, yaw = YAW, pitch = PITCH) => {
    const rr = Math.sqrt(1 - y * y);
    return turn(rr * Math.cos(a), y, rr * Math.sin(a), yaw, pitch)[2];
  };

  it("splits a ring across the middle into the half facing the viewer and the half behind", () => {
    const r = ringArcs(0.2, YAW, PITCH)!;
    const [f0, f1] = r.front!;
    const [b0, b1] = r.back!;
    expect(depth(0.2, f0)).toBeCloseTo(0, 10);
    expect(depth(0.2, f1)).toBeCloseTo(0, 10);
    expect(depth(0.2, (f0 + f1) / 2)).toBeGreaterThan(0);
    expect(depth(0.2, (b0 + b1) / 2)).toBeLessThan(0);
    // Together the two arcs go once round the ring.
    expect(f1 - f0 + (b1 - b0)).toBeCloseTo(2 * Math.PI, 10);
    expect(b0).toBeCloseTo(f1, 10);
  });

  it("puts the agent's bead on the point of the ring nearest the viewer", () => {
    const r = ringArcs(-0.3, YAW, PITCH)!;
    const best = depth(-0.3, r.bead!);
    for (let s = 0; s < 360; s++) {
      expect(depth(-0.3, (s / 360) * 2 * Math.PI)).toBeLessThanOrEqual(best + 1e-12);
    }
  });

  it("shows a small ring near the top whole, when the top leans towards the viewer", () => {
    // A Skilled team: 9 monkeys beat it, so its ring sits near the top.
    const r = ringArcs(lineY({ beaten: 991, tied: 0, lost: 9 }), YAW, PITCH)!;
    expect(r.back).toBeNull();
    expect(r.front![1] - r.front![0]).toBeCloseTo(2 * Math.PI, 10);
    expect(r.bead).not.toBeNull();
  });

  it("hides a small ring near the bottom whole, with no bead", () => {
    const r = ringArcs(-0.98, YAW, PITCH)!;
    expect(r.front).toBeNull();
    expect(r.bead).toBeNull();
    expect(r.back![1] - r.back![0]).toBeCloseTo(2 * Math.PI, 10);
  });

  it("draws no ring at the poles, where it would be a point", () => {
    expect(ringArcs(1, YAW, PITCH)).toBeNull();
    expect(ringArcs(-1, YAW, PITCH)).toBeNull();
  });
});
