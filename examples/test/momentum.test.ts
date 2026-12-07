import { describe, expect, it } from "vitest";
import { momentumPs } from "../enter-agent";

/** A CoinGecko minute-OHLCV body (newest first) whose close moves from 1 to `last` over 30′. */
function body(last: number, minutes = 31) {
  const now = 1_796_623_200;
  const list: number[][] = [];
  for (let i = 0; i < minutes; i++) {
    const close = i === 0 ? last : 1;
    list.push([now - 60 * i, close, close, close, close, 10]);
  }
  return { data: { attributes: { ohlcv_list: list } } };
}

describe("momentumPs", () => {
  it("maps +2% over 30 minutes to 6000 and −20% to the 500 floor", () => {
    expect(momentumPs([body(1.02), body(0.8)])).toEqual([6000, 500]);
  });

  it("gives 5000 when a body has no candle from 30 minutes before", () => {
    expect(momentumPs([body(1.5, 10), { nonsense: true }])).toEqual([5000, 5000]);
  });
});
