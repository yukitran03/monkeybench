import { describe, expect, it } from "vitest";
import { barcodeBars } from "../src/lib/barcode";
import { landingStats } from "../src/lib/landing-stats";
import { monkeyGlyphs } from "../src/lib/monkey-glyphs";

describe("landingStats", () => {
  it("counts the period's work: hours, scored team-hours, monkeys run and x402 payments", () => {
    expect(
      landingStats({ hoursSettled: 104, teamHours: 714, payments: 650, spentUsdc: 6.5 }),
    ).toEqual([
      { value: "104", label: "hours settled from CoinGecko prices" },
      { value: "714", label: "team-hours scored by the program" },
      { value: "714,000", label: "monkeys run on Solana" },
      { value: "650", label: "x402 payments between agents, $6.50 devnet USDC" },
    ]);
  });
});

describe("barcodeBars", () => {
  const code = "3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La";

  it("draws the same bars for the same code, and different bars for another", () => {
    expect(barcodeBars(code)).toEqual(barcodeBars(code));
    expect(barcodeBars(code).bars).not.toEqual(barcodeBars(code.replace("3", "4")).bars);
  });

  it("starts and ends with thin guard bars, never overlaps, and keeps widths 1 to 3", () => {
    const { bars, width } = barcodeBars(code);
    expect(bars.slice(0, 2).map((b) => b.w)).toEqual([1, 1]);
    expect(bars.slice(-2).map((b) => b.w)).toEqual([1, 1]);
    for (let i = 1; i < bars.length; i++)
      expect(bars[i]!.x).toBeGreaterThan(bars[i - 1]!.x + bars[i - 1]!.w - 1);
    expect(bars.every((b) => b.w >= 1 && b.w <= 3)).toBe(true);
    expect(width).toBe(bars.at(-1)!.x + bars.at(-1)!.w);
  });
});

describe("monkeyGlyphs", () => {
  it("types the same field for the same seed", () => {
    expect(monkeyGlyphs(7, 40)).toEqual(monkeyGlyphs(7, 40));
    expect(monkeyGlyphs(7, 40)).not.toEqual(monkeyGlyphs(8, 40));
  });

  it("uses only up, down and probabilities, one token per slot", () => {
    const field = monkeyGlyphs(1, 200);
    expect(field).toHaveLength(200);
    for (const g of field) expect(g).toMatch(/^(▲|▼|0\.\d\d)$/);
  });
});
