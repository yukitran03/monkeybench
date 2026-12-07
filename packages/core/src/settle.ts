import type { Outcome } from "./score";

/** A CoinGecko 1-minute OHLCV row: [timestamp (s, minute start), open, high, low, close, volume]. */
export type Candle = [ts: number, o: number, h: number, l: number, c: number, v: number];

const FEE_PER_SWAP = 0.0025;
const TRADE_USD = 100;
const COST_FLOOR = 0.005;
const MAX_PRICE_AGE_SEC = 300;
const WINDOW_SEC = 3600;
const MAX_MISSING_MINUTES = 10;

/**
 * Round-trip cost a $100 trade pays in this pool: two swap fees plus the price impact of entering
 * and leaving a constant-product pool holding `reserveUsd`. A call only counts as "up" above this.
 */
export function costThreshold(reserveUsd: number): number {
  if (!(reserveUsd > 0)) throw new Error("costThreshold: reserve must be positive");
  return Math.max(COST_FLOOR, 2 * FEE_PER_SWAP + 2 * ((2 * TRADE_USD) / reserveUsd));
}

/** Close of the latest candle at or before `ts`, if it is at most `maxAgeSec` old. */
export function priceAt(
  candles: readonly Candle[],
  ts: number,
  maxAgeSec = MAX_PRICE_AGE_SEC,
): number | null {
  let best: Candle | undefined;
  for (const candle of candles) {
    if (candle[0] <= ts && (best === undefined || candle[0] > best[0])) best = candle;
  }
  return best !== undefined && ts - best[0] <= maxAgeSec ? best[4] : null;
}

/** How one call settled. `y` is null when the call is void. */
export interface Settlement {
  entry: number | null;
  exit: number | null;
  ret: number | null;
  y: Outcome | null;
  missingMinutes: number;
  void: boolean;
  reason?: "entry" | "exit" | "gaps";
}

/**
 * Settles the call "net return from T to T+60 min beats c". Minutes without a candle had no
 * trades; entry and exit carry the last close forward for up to 300 s. The call is void when
 * either price is missing or 10 or more of the 61 minutes have no candle.
 */
export function settleCall(candles: readonly Candle[], T: number, c: number): Settlement {
  const minutesWithCandle = new Set(candles.map((candle) => candle[0]));
  let missingMinutes = 0;
  for (let ts = T; ts <= T + WINDOW_SEC; ts += 60) if (!minutesWithCandle.has(ts)) missingMinutes++;

  const entry = priceAt(candles, T);
  const exit = priceAt(candles, T + WINDOW_SEC);
  const voided = (reason: Settlement["reason"]): Settlement => ({
    entry,
    exit,
    ret: null,
    y: null,
    missingMinutes,
    void: true,
    reason,
  });
  if (entry === null) return voided("entry");
  if (exit === null) return voided("exit");
  if (missingMinutes >= MAX_MISSING_MINUTES) return voided("gaps");

  const ret = exit / entry - 1;
  return { entry, exit, ret, y: ret > c ? 1 : 0, missingMinutes, void: false };
}
