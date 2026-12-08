import { describe, expect, it } from "vitest";
import { XMAS_CLASS, XMAS_KEY, XMAS_SCRIPT, flakes, modeOf, settingsFor } from "../src/lib/xmas";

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

  it("keeps every flake small, on screen and on its own beat", () => {
    for (const f of flakes(40)) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x).toBeLessThan(100);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeLessThan(100);
      expect(f.size).toBeGreaterThanOrEqual(2);
      expect(f.size).toBeLessThanOrEqual(6);
      expect(f.fall).toBeGreaterThanOrEqual(9);
      expect(f.fall).toBeLessThanOrEqual(18);
      // Already part-way down when the page opens: no wall of snow arriving at once.
      expect(f.wait).toBeLessThanOrEqual(0);
      expect(f.wait).toBeGreaterThan(-f.fall);
    }
  });
});
