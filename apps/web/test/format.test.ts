import { describe, expect, it } from "vitest";
import {
  countdownText,
  fmtBrier,
  fmtPct,
  fmtPercentile,
  fmtPrice,
  fmtUsd,
  initials,
  shortHash,
  utcHour,
} from "../src/lib/format";

describe("format", () => {
  it("formats USD amounts like a market table", () => {
    expect(fmtUsd(12.3)).toBe("$12.30");
    expect(fmtUsd(1234)).toBe("$1.2K");
    expect(fmtUsd(2_500_000)).toBe("$2.50M");
    expect(fmtUsd(null)).toBe("—");
  });

  it("keeps three significant digits for tiny prices", () => {
    expect(fmtPrice(0.00042)).toBe("$0.000420");
    expect(fmtPrice(1.5)).toBe("$1.500");
    expect(fmtPrice(null)).toBe("—");
  });

  it("signs percentage changes", () => {
    expect(fmtPct(3.5)).toBe("+3.5%");
    expect(fmtPct(-12.25)).toBe("-12.3%");
    expect(fmtPct(null)).toBe("—");
  });

  it("formats Brier scores and percentiles", () => {
    expect(fmtBrier(0.161234)).toBe("0.1612");
    expect(fmtPercentile(0.97)).toBe("97th");
    expect(fmtPercentile(0.91)).toBe("91st");
    expect(fmtPercentile(0.12)).toBe("12th");
    expect(fmtPercentile(0.03)).toBe("3rd");
  });

  it("shortens hashes and names hours in UTC", () => {
    expect(shortHash("4uQxN2abcdefgh9Lk2")).toBe("4uQx…9Lk2");
    expect(utcHour(1_796_623_200)).toBe("06:00 UTC");
  });

  it("makes initials for tokens without a logo", () => {
    expect(initials("jellyjelly")).toBe("JE");
    expect(initials("$WIF")).toBe("WI");
  });
});

describe("tiny prices and countdowns", () => {
  it("writes prices below $0.0001 with a subscript count of zeros, like CoinGecko", () => {
    expect(fmtPrice(0.00000012)).toBe("$0.0₆120");
    expect(fmtPrice(0.0000456)).toBe("$0.0₄456");
    expect(fmtPrice(0.00042)).toBe("$0.000420");
  });

  it("counts down in mm:ss and says settling once the time has passed", () => {
    expect(countdownText(1000, 1000 - 125)).toBe("02:05");
    expect(countdownText(1000, 1000)).toBe("00:00");
    expect(countdownText(1000, 1001)).toBe("settling…");
  });
});
