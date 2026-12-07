import { describe, expect, it } from "vitest";
import { dropPlan, pathTo } from "../src/lib/galton";

describe("dropPlan", () => {
  const counts = [1, 4, 10, 20, 30, 20, 10, 4, 1];

  it("drops exactly n balls, each bin within one ball of its share of the histogram", () => {
    const plan = dropPlan(counts, 300, 7);
    expect(plan).toHaveLength(300);
    const total = counts.reduce((a, b) => a + b, 0);
    counts.forEach((c, bin) => {
      const got = plan.filter((b) => b === bin).length;
      expect(Math.abs(got - (300 * c) / total)).toBeLessThanOrEqual(1);
    });
  });

  it("is the same plan for the same seed and another order for another seed", () => {
    expect(dropPlan(counts, 100, 1)).toEqual(dropPlan(counts, 100, 1));
    expect(dropPlan(counts, 100, 1)).not.toEqual(dropPlan(counts, 100, 2));
  });

  it("drops nothing for an empty histogram", () => {
    expect(dropPlan([0, 0, 0], 50, 1)).toEqual([]);
  });
});

describe("pathTo", () => {
  it("bounces right exactly `bin` times on the way through the pegs", () => {
    for (const bin of [0, 3, 8]) {
      const path = pathTo(bin, 8, 42 + bin);
      expect(path).toHaveLength(8);
      expect(path.filter((step) => step === 1)).toHaveLength(bin);
    }
  });
});
