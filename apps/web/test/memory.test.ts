import { describe, expect, it } from "vitest";
import { ciAxis, memoryReading, signed } from "../src/lib/memory";

describe("signed", () => {
  it("writes the sign of a difference, and none for zero", () => {
    expect(signed(0.0042)).toBe("+0.004");
    expect(signed(-0.0042)).toBe("−0.004");
    expect(signed(0)).toBe("0.000");
    expect(signed(-0.00001)).toBe("0.000");
  });
});

describe("ciAxis", () => {
  it("centres zero and fits the interval and the point with room to spare", () => {
    const axis = ciAxis(-0.004, -0.01, 0.002);
    expect(axis.at(0)).toBe(50);
    expect(axis.at(-0.01)).toBeGreaterThan(5);
    expect(axis.at(-0.01)).toBeLessThan(50);
    expect(axis.at(0.002)).toBeGreaterThan(50);
  });

  it("keeps a usable scale when the interval has no width", () => {
    const axis = ciAxis(0, 0, 0);
    expect(axis.at(0)).toBe(50);
    expect(axis.at(0.01)).toBeLessThanOrEqual(95);
  });
});

describe("memoryReading", () => {
  it("says when the twins have called identically, instead of drawing an empty interval", () => {
    expect(memoryReading(0, 0, 0)).toBe("identical");
  });

  it("reads the interval against zero", () => {
    expect(memoryReading(-0.01, -0.02, -0.001)).toBe("helps");
    expect(memoryReading(0.01, 0.002, 0.02)).toBe("hurts");
    expect(memoryReading(-0.002, -0.01, 0.004)).toBe("unclear");
  });
});
