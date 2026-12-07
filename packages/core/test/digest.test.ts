import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalJson, digestFlow, digestMomentum, digestSafety } from "../src/index";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/inputs-blip.json", import.meta.url), "utf8"),
) as Record<string, unknown>;

/** Minute candles, newest first like CoinGecko: close rises from 1.00 by 0.01 per minute. */
function minuteCandles(count: number, volume = 10) {
  const list = Array.from({ length: count }, (_, i) => [i * 60, 1, 1, 1, 1 + i / 100, volume]);
  return { data: { attributes: { ohlcv_list: list.reverse() } } };
}

function hourCandles(closes: number[]) {
  const list = closes.map((c, i) => [i * 3600, c, c, c, c, 1000]);
  return { data: { attributes: { ohlcv_list: list.reverse() } } };
}

describe("digestMomentum", () => {
  it("measures returns, volume and activity over the last hour", () => {
    const d = digestMomentum(
      minuteCandles(61),
      hourCandles(Array.from({ length: 25 }, (_, i) => 1 + i)),
    );
    expect(d.price).toBeCloseTo(1.6, 9);
    expect(d.ret_60m).toBeCloseTo(0.6, 6);
    expect(d.ret_5m).toBeCloseTo(1.6 / 1.55 - 1, 6);
    expect(d.volume_60m_usd).toBe(600);
    expect(d.active_minutes_60m).toBe(60);
    expect(d.volume_trend).toBeCloseTo(1, 6);
    expect(d.ret_24h).toBeCloseTo(25 / 1 - 1, 6);
  });

  it("returns nulls rather than NaN when history is short", () => {
    const d = digestMomentum(minuteCandles(2), hourCandles([1]));
    expect(d.ret_60m).toBeNull();
    expect(d.ret_24h).toBeNull();
    expect(() => canonicalJson(d)).not.toThrow();
  });
});

describe("digestFlow", () => {
  it("sums net buying and profitable top traders", () => {
    const pool = {
      data: {
        attributes: {
          transactions: {
            m5: { buys: 1, sells: 2, buyers: 1, sellers: 2 },
            h1: { buys: 30, sells: 10, buyers: 20, sellers: 8 },
          },
          volume_usd: { m5: "100", h1: "5000" },
          price_change_percentage: { m5: "1.5", h1: "-3", h6: "10" },
        },
      },
    };
    const trades = {
      data: [
        {
          attributes: {
            kind: "buy",
            volume_in_usd: "100",
            block_timestamp: "2026-12-07T05:00:00Z",
          },
        },
        {
          attributes: {
            kind: "buy",
            volume_in_usd: "100",
            block_timestamp: "2026-12-07T05:01:00Z",
          },
        },
        {
          attributes: {
            kind: "sell",
            volume_in_usd: "50",
            block_timestamp: "2026-12-07T05:02:00Z",
          },
        },
      ],
    };
    const traders = {
      data: {
        attributes: {
          traders: [
            { realized_pnl_usd: "300" },
            { realized_pnl_usd: "100" },
            { realized_pnl_usd: "-50" },
          ],
        },
      },
    };
    const d = digestFlow(pool, trades, traders);
    expect(d.tx_h1).toEqual({ buys: 30, sells: 10, buyers: 20, sellers: 8 });
    expect(d.net_buy_usd).toBe(150);
    expect(d.buy_share).toBeCloseTo(2 / 3, 5); // digests keep 6 significant digits
    expect(d.largest_trade_usd).toBe(100);
    expect(d.top_traders_profitable).toBe(2);
    expect(d.top3_pnl_share).toBeCloseTo(1, 9);
    expect(d.price_change_h1_pct).toBe(-3);
  });
});

describe("digestSafety", () => {
  it("reads holder concentration and scores from token info and top holders", () => {
    const d = digestSafety(fixture.info, fixture.topHolders);
    const attrs = (fixture.info as { data: { attributes: Record<string, unknown> } }).data
      .attributes;
    const holders = attrs.holders as { count: number; distribution_percentage: { top_10: string } };
    expect(d.holder_count).toBe(holders.count);
    expect(d.top10_pct).toBeCloseTo(Number(holders.distribution_percentage.top_10), 6);
    expect(d.gt_score).toBeCloseTo(attrs.gt_score as number, 3); // 6 significant digits
    expect(d.top_holder_ex_lp_pct).toBeGreaterThanOrEqual(0);
  });
});

describe("digests on a real response set", () => {
  it("stay under 1,500 characters of canonical JSON each", () => {
    const digests = [
      digestFlow(fixture.pool, fixture.trades, fixture.topTraders),
      digestSafety(fixture.info, fixture.topHolders),
      digestMomentum(fixture.ohlcvMinute, fixture.ohlcvHour),
    ];
    for (const d of digests) expect(canonicalJson(d).length).toBeLessThan(1500);
  });
});
