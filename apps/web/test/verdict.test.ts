import { describe, expect, it } from "vitest";
import { MIN_HOURS, verdict } from "../src/lib/verdict";

const row = (hours: number, percentile: number | null, missedHours = 0) => ({
  hours,
  percentile,
  missedHours,
});

describe("verdict", () => {
  it("calls it too early before 24 revealed hours, whatever the percentile", () => {
    expect(MIN_HOURS).toBe(24);
    expect(verdict(row(23, 0.999))).toEqual({
      kind: "early",
      label: "Too early",
      detail: "23 of 24 hours",
    });
    expect(verdict(row(0, null)).kind).toBe("early");
  });

  it("calls a team skilled from 990 monkeys beaten (a 1-in-100 result for luck)", () => {
    expect(verdict(row(24, 0.99))).toEqual({
      kind: "skill",
      label: "Skilled",
      detail: "beats 990 of 1,000 monkeys",
    });
    expect(verdict(row(24, 0.9895)).kind).toBe("luck");
  });

  it("calls 10 or fewer monkeys beaten worse than luck", () => {
    expect(verdict(row(30, 0.01)).kind).toBe("worse");
    expect(verdict(row(30, 0.0105)).kind).toBe("luck");
  });

  it("says no edge yet anywhere inside the monkeys' range", () => {
    expect(verdict(row(48, 0.62))).toEqual({
      kind: "luck",
      label: "No edge yet",
      detail: "beats 620 of 1,000 monkeys",
    });
  });

  it("never calls a team skilled once a sealed hour went unrevealed", () => {
    expect(verdict(row(100, 0.999, 1))).toEqual({
      kind: "incomplete",
      label: "Incomplete",
      detail: "1 sealed hour never revealed",
    });
    expect(verdict(row(3, 0.5, 2)).detail).toBe("2 sealed hours never revealed");
  });
});
