import { describe, expect, it } from "vitest";
import type { AgentRow } from "../src/lib/arena";
import { shareCard } from "../src/lib/share";
import { verdict } from "../src/lib/verdict";

function row(hours: number, percentile: number | null, missedHours = 0): AgentRow {
  return {
    name: "mb-safety+mem",
    wallet: "W",
    entrant: "E",
    house: true,
    hours,
    calls: hours * 6,
    missedHours,
    brier: 0.2,
    percentile,
    monkeysWorse: 0,
    coverage: 1,
    firstT: 0,
    lastT: 0,
    verdict: verdict({ hours, percentile, missedHours }),
    pile: null,
  };
}

describe("shareCard", () => {
  it("leads with the verdict and the monkeys beaten for a judged team", () => {
    expect(shareCard(row(41, 0.9935), true)).toEqual({
      name: "Safety Check (memory)",
      verdict: "Skilled",
      beats: "994",
      note: "41 hours revealed on Solana, scored by the program on CoinGecko prices",
    });
  });

  it("says too early and test run, so an early or unofficial card is not read as a result", () => {
    const card = shareCard(row(3, 0.62), false);
    expect(card.verdict).toBe("Too early · 3 of 24 hours");
    expect(card.beats).toBe("620");
    expect(card.note).toBe(
      "3 hours revealed on Solana, scored by the program on CoinGecko prices · test run, not counted",
    );
  });

  it("shows a dash before the first scored hour", () => {
    expect(shareCard(row(0, null), true).beats).toBe("—");
  });
});

describe("shareCard note", () => {
  it("says hour, not hours, for a single hour", () => {
    expect(shareCard(row(1, 0.3), true).note).toMatch(/^1 hour revealed on Solana/);
  });
});
