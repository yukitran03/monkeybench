import { describe, expect, it } from "vitest";
import { costThreshold, priceAt, settleCall, type Candle } from "../src/index";

const T = 1_796_619_600; // a UTC hour start

/** One candle per minute from T to T+3600, close given by fn(minute index). */
function minutes(
  close: (i: number) => number,
  skip: (i: number) => boolean = () => false,
): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i <= 60; i++) {
    if (skip(i)) continue;
    const c = close(i);
    out.push([T + i * 60, c, c, c, c, 100]);
  }
  return out;
}

describe("costThreshold", () => {
  it("adds fees and the price impact of a $100 round trip", () => {
    expect(costThreshold(50_000)).toBeCloseTo(0.013, 9);
  });

  it("approaches the 0.5% floor for very deep pools", () => {
    expect(costThreshold(1e9)).toBeCloseTo(0.005, 6);
  });
});

describe("priceAt", () => {
  it("uses the latest close at or before the minute, up to 300 s old", () => {
    const candles: Candle[] = [[T - 120, 1, 1, 1, 0.98, 5]];
    expect(priceAt(candles, T)).toBe(0.98);
    expect(priceAt([[T - 400, 1, 1, 1, 0.98, 5]], T)).toBeNull();
  });
});

describe("settleCall", () => {
  it("scores y = 1 when the hour's return beats the cost threshold", () => {
    const r = settleCall(
      minutes((i) => (i === 60 ? 1.02 : 1)),
      T,
      0.013,
    );
    expect(r.void).toBe(false);
    expect(r.ret).toBeCloseTo(0.02, 9);
    expect(r.y).toBe(1);
  });

  it("scores y = 0 when the return is below the cost threshold", () => {
    expect(
      settleCall(
        minutes((i) => (i === 60 ? 1.01 : 1)),
        T,
        0.013,
      ).y,
    ).toBe(0);
  });

  it("takes the entry from an earlier minute when minute T has no trades", () => {
    const candles: Candle[] = [
      [T - 120, 1, 1, 1, 0.5, 1],
      ...minutes(
        () => 1,
        (i) => i === 0,
      ),
    ];
    expect(settleCall(candles, T, 0.013).entry).toBe(0.5);
  });

  it("voids the call when the entry price is older than 300 s", () => {
    const candles: Candle[] = [
      [T - 400, 1, 1, 1, 1, 1],
      ...minutes(
        () => 1,
        (i) => i < 6,
      ),
    ];
    const r = settleCall(candles, T, 0.013);
    expect(r.void).toBe(true);
    expect(r.reason).toBe("entry");
    expect(r.y).toBeNull();
  });

  it("voids the call when 10 of the 61 minutes have no candle", () => {
    const r = settleCall(
      minutes(
        () => 1,
        (i) => i >= 20 && i < 30,
      ),
      T,
      0.013,
    );
    expect(r.missingMinutes).toBe(10);
    expect(r.void).toBe(true);
    expect(r.reason).toBe("gaps");
  });

  it("keeps the call when 9 minutes have no candle", () => {
    const r = settleCall(
      minutes(
        () => 1,
        (i) => i >= 20 && i < 29,
      ),
      T,
      0.013,
    );
    expect(r.missingMinutes).toBe(9);
    expect(r.void).toBe(false);
  });

  it("gives the same result for unsorted candles", () => {
    const candles = minutes((i) => 1 + i / 1000);
    const shuffled = [...candles].reverse();
    expect(settleCall(shuffled, T, 0.013)).toEqual(settleCall(candles, T, 0.013));
  });
});
