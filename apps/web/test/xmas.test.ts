import { describe, expect, it } from "vitest";
import {
  BULB_COLORS,
  CHASE_SECONDS,
  XMAS_CLASS,
  XMAS_KEY,
  XMAS_SCRIPT,
  flakes,
  lightString,
  modeOf,
  settingsFor,
} from "../src/lib/xmas";

/** Runs the pre-paint script against a stand-in page and storage. */
function runScript(stored: string | null, storageThrows = false) {
  const classes = new Set<string>();
  const document = {
    documentElement: { classList: { add: (c: string) => classes.add(c) } },
  };
  const localStorage = {
    getItem: (k: string) => {
      if (storageThrows) throw new Error("blocked");
      return k === XMAS_KEY ? stored : null;
    },
  };
  new Function("document", "localStorage", XMAS_SCRIPT)(document, localStorage);
  return classes;
}

describe("Christmas mode", () => {
  it("is a third mode on top of the dark palette", () => {
    expect(settingsFor("christmas")).toEqual({ theme: "dark", xmas: true });
    expect(settingsFor("dark")).toEqual({ theme: "dark", xmas: false });
    expect(settingsFor("light")).toEqual({ theme: "light", xmas: false });
  });

  it("reads the mode back from the theme and the decorations", () => {
    expect(modeOf("dark", true)).toBe("christmas");
    expect(modeOf("dark", false)).toBe("dark");
    expect(modeOf("light", false)).toBe("light");
    expect(modeOf(undefined, false)).toBe("light");
  });

  it("decorates the page before it paints, only for readers who chose it", () => {
    expect(runScript("1")).toEqual(new Set([XMAS_CLASS]));
    expect(runScript("0").size).toBe(0);
    expect(runScript(null).size).toBe(0);
  });

  it("leaves the page plain when storage is blocked", () => {
    expect(runScript("1", true).size).toBe(0);
  });
});

describe("flakes", () => {
  it("scatters the same snow on every render, so server and browser agree", () => {
    expect(flakes(40)).toEqual(flakes(40));
    expect(new Set(flakes(40).map((f) => f.x)).size).toBeGreaterThan(30);
  });

  it("keeps every flake a small crystal, on screen and on its own beat", () => {
    for (const f of flakes(40)) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x).toBeLessThan(100);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeLessThan(100);
      // Big enough to show its six arms, small enough to stay snow.
      expect(f.size).toBeGreaterThanOrEqual(8);
      expect(f.size).toBeLessThanOrEqual(16);
      expect([0, 1, 2]).toContain(f.shape);
      expect(f.spin).toBeGreaterThanOrEqual(8);
      expect(f.spin).toBeLessThanOrEqual(20);
      expect(f.fall).toBeGreaterThanOrEqual(9);
      expect(f.fall).toBeLessThanOrEqual(18);
      // Already part-way down when the page opens: no wall of snow arriving at once.
      expect(f.wait).toBeLessThanOrEqual(0);
      expect(f.wait).toBeGreaterThan(-f.fall);
    }
  });

  it("uses all three crystals and turns both ways", () => {
    const snow = flakes(32);
    expect(new Set(snow.map((f) => f.shape))).toEqual(new Set([0, 1, 2]));
    expect(new Set(snow.map((f) => f.turn))).toEqual(new Set(["normal", "reverse"]));
  });
});

describe("lightString", () => {
  const string = lightString(2560);

  it("hangs the same way on every render, so server and browser agree", () => {
    expect(lightString(2560)).toEqual(string);
  });

  it("spans the width, from a hook off the left edge, with uneven swags", () => {
    expect(string.hooks[0]?.x).toBeLessThan(0);
    expect(string.hooks.at(-1)?.x).toBeLessThan(2560);
    const gaps = string.hooks.slice(1).map((h, i) => h.x - (string.hooks[i]?.x ?? 0));
    expect(new Set(gaps).size).toBeGreaterThan(3);
    expect(string.cable.startsWith("M-40 ")).toBe(true);
  });

  it("clips three bulbs to every swag, left to right, below the hooks and inside the strip", () => {
    expect(string.bulbs).toHaveLength(string.hooks.length * 3);
    for (const [i, b] of string.bulbs.entries()) {
      if (i > 0) expect(b.x).toBeGreaterThan(string.bulbs[i - 1]!.x);
      expect(b.y).toBeGreaterThan(3);
      expect(b.y).toBeLessThan(24);
      expect(Math.abs(b.tilt)).toBeLessThan(40);
      expect(BULB_COLORS).toContain(b.color);
    }
  });

  it("uses all four colours, never the same twice in a row", () => {
    expect(new Set(string.bulbs.map((b) => b.color))).toEqual(new Set(BULB_COLORS));
    for (const [i, b] of string.bulbs.entries())
      if (i > 0) expect(b.color).not.toBe(string.bulbs[i - 1]!.color);
  });

  it("tilts the bulbs with the cable: down the left slope, level in the middle, up the right", () => {
    const [left, middle, right] = string.bulbs;
    expect(left!.tilt).toBeGreaterThan(5);
    expect(Math.abs(middle!.tilt)).toBeLessThan(3);
    expect(right!.tilt).toBeLessThan(-5);
  });

  it("runs the chase left to right: each bulb lights a step after its left neighbour", () => {
    for (const b of string.bulbs) {
      expect(b.wait).toBeLessThanOrEqual(0);
      expect(b.wait).toBeGreaterThan(-CHASE_SECONDS);
    }
    const [a, b] = string.bulbs;
    expect(((b!.wait - a!.wait + CHASE_SECONDS) % CHASE_SECONDS).toFixed(2)).toBe("0.28");
  });
});
