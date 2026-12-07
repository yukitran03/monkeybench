import { describe, expect, it } from "vitest";
import { histogram } from "../src/index";

describe("histogram", () => {
  it("counts every value once", () => {
    const counts = histogram([0.11, 0.12, 0.16, 0.26, 0.29], 4, 0.1, 0.3);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(5);
    expect(counts).toEqual([2, 1, 0, 2]);
  });

  it("puts values outside the range in the first or last bin", () => {
    expect(histogram([-1, 99], 3, 0, 1)).toEqual([1, 0, 1]);
  });

  it("handles a zero-width range", () => {
    expect(histogram([0.2, 0.2], 3, 0.2, 0.2)).toEqual([2, 0, 0]);
  });
});
