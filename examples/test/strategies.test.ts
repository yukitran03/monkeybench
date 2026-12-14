import { describe, expect, it } from "vitest";
import { bouncePs, momentumPs, strategyFor, volumePs } from "../enter-agent";

const NOW = 1_796_623_200;

/**
 * A CoinGecko minute-OHLCV body, newest first: minute i (0 = newest) closes at close(i) with
 * volume(i), over `minutes` minutes.
 */
function series(close: (i: number) => number, volume: (i: number) => number, minutes = 31) {
  const list: number[][] = [];
  for (let i = 0; i < minutes; i++) {
    const c = close(i);
    list.push([NOW - 60 * i, c, c, c, c, volume(i)]);
  }
  return { data: { attributes: { ohlcv_list: list } } };
}

/** Closes at `last` now and 1 before; volume `recent` in the last 5 minutes, 10 before that. */
const surge = (last: number, recent: number) =>
  series(
    (i) => (i === 0 ? last : 1),
    (i) => (i < 5 ? recent : 10),
  );

describe("bouncePs", () => {
  it("bets against the last 30 minutes: +2% gives 4000 and −20% the 9500 cap", () => {
    expect(bouncePs([surge(1.02, 10), surge(0.8, 10)])).toEqual([4000, 9500]);
  });

  it("gives 5000 when a body has no candle from 30 minutes before", () => {
    expect(
      bouncePs([
        series(
          () => 2,
          () => 10,
          10,
        ),
        { nonsense: true },
      ]),
    ).toEqual([5000, 5000]);
  });
});

describe("volumePs", () => {
  it("follows the last 5 minutes when volume triples: a rise gives 9000, a fall 1000", () => {
    expect(volumePs([surge(1.01, 30), surge(0.99, 30)])).toEqual([9000, 1000]);
  });

  it("leans less on a smaller surge: 1.5 times the volume and a rise give 6000", () => {
    expect(volumePs([surge(1.01, 15)])).toEqual([6000]);
  });

  it("gives 5000 without a surge, a flat price, earlier volume or enough candles", () => {
    expect(
      volumePs([
        surge(1.01, 10),
        surge(1, 30),
        series(
          (i) => (i === 0 ? 1.01 : 1),
          (i) => (i < 5 ? 30 : 0),
        ),
        series(
          () => 1,
          () => 10,
          3,
        ),
        { nonsense: true },
      ]),
    ).toEqual([5000, 5000, 5000, 5000, 5000]);
  });
});

describe("strategyFor", () => {
  it("picks a rule by name, momentum by default", () => {
    expect(strategyFor(undefined)).toBe(momentumPs);
    expect(strategyFor("bounce")).toBe(bouncePs);
    expect(strategyFor("volume")).toBe(volumePs);
  });

  it("refuses a name it doesn't know", () => {
    expect(() => strategyFor("moon")).toThrow(/momentum, bounce or volume/);
  });
});
