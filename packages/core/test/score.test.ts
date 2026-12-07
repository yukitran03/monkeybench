import { describe, expect, it } from "vitest";
import {
  brier,
  brierSkill,
  climatologyP,
  meanBrier,
  pairedDelta,
  percentileVsMonkeys,
} from "../src/index";

describe("brier", () => {
  it("is the squared error between p and the outcome", () => {
    expect(brier(0.7, 1)).toBeCloseTo(0.09, 12);
    expect(brier(0.7, 0)).toBeCloseTo(0.49, 12);
  });

  it("averages over items", () => {
    expect(
      meanBrier([
        { p: 0.7, y: 1 },
        { p: 0.7, y: 0 },
      ]),
    ).toBeCloseTo(0.29, 12);
  });
});

describe("brierSkill", () => {
  it("is 1 minus the ratio to the reference", () => {
    expect(brierSkill(0.2, 0.25)).toBeCloseTo(0.2, 12);
  });
});

describe("climatologyP", () => {
  it("is 0.5 with no history and the base rate otherwise", () => {
    expect(climatologyP([])).toBe(0.5);
    expect(climatologyP([1, 0, 1, 1])).toBe(0.75);
  });
});

describe("percentileVsMonkeys", () => {
  it("counts worse monkeys as 1 and ties as 0.5", () => {
    expect(percentileVsMonkeys(0.2, [0.25, 0.22, 0.2, 0.18])).toBe(0.625);
  });
});

describe("pairedDelta", () => {
  it("is the mean of brier(on) minus brier(off)", () => {
    expect(pairedDelta([{ pOn: 0.8, pOff: 0.5, y: 1, batch: 1 }])).toBeCloseTo(0.04 - 0.25, 12);
  });
});
