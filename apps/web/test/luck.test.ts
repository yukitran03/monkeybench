import { describe, expect, it } from "vitest";
import { luckySkilled } from "../src/lib/verdict";

describe("luckySkilled", () => {
  it("expects about 6 lucky Skilled verdicts per 100 no-skill teams judged over five days", () => {
    expect(luckySkilled(0)).toBe(0);
    expect(luckySkilled(8)).toBeCloseTo(0.48);
    expect(luckySkilled(100)).toBeCloseTo(6);
  });
});
