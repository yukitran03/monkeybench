import { priceAt, type Candle } from "./settle";

/** Compact features an analyst reads for one token. Numbers keep 6 significant digits. */
export interface MomentumDigest {
  price: number | null;
  ret_5m: number | null;
  ret_15m: number | null;
  ret_60m: number | null;
  ret_24h: number | null;
  volatility_60m: number | null;
  volume_15m_usd: number;
  volume_60m_usd: number;
  volume_trend: number | null;
  active_minutes_60m: number;
}

export interface TxCounts {
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
}

export interface FlowDigest {
  tx_m5: TxCounts;
  tx_h1: TxCounts;
  volume_m5_usd: number | null;
  volume_h1_usd: number | null;
  price_change_m5_pct: number | null;
  price_change_h1_pct: number | null;
  price_change_h6_pct: number | null;
  trades_n: number;
  net_buy_usd: number;
  buy_share: number | null;
  largest_trade_usd: number;
  top_traders_profitable: number;
  top3_pnl_share: number | null;
}

export interface SafetyDigest {
  gt_score: number | null;
  holder_count: number | null;
  top10_pct: number | null;
  top10_ex_lp_pct: number;
  top_holder_ex_lp_pct: number;
  dev_holding_pct: number | null;
  is_honeypot: string | null;
}

type Obj = Record<string, unknown>;

function obj(value: unknown): Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Obj) : {};
}

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** A finite number from a number or numeric string, else null. */
function num(value: unknown): number | null {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value !== ""
        ? Number(value)
        : NaN;
  return Number.isFinite(n) ? n : null;
}

function sig(value: number | null): number | null {
  return value === null || !Number.isFinite(value) ? null : Number(value.toPrecision(6));
}

function attributes(raw: unknown): Obj {
  return obj(obj(obj(raw).data).attributes);
}

/** CoinGecko OHLCV rows, oldest first. */
export function candlesFrom(raw: unknown): Candle[] {
  return arr(attributes(raw).ohlcv_list)
    .map((row) => arr(row).map((x) => num(x)))
    .filter((row): row is number[] => row.length >= 6 && row.every((x) => x !== null))
    .map((row) => [row[0]!, row[1]!, row[2]!, row[3]!, row[4]!, row[5]!] as Candle)
    .sort((a, b) => a[0] - b[0]);
}

function ret(now: number | null, then: number | null): number | null {
  return now === null || then === null || then === 0 ? null : now / then - 1;
}

/** Price moves, volatility and volume over the last hour (minute candles) and day (hour candles). */
export function digestMomentum(minuteRaw: unknown, hourRaw: unknown): MomentumDigest {
  const minutes = candlesFrom(minuteRaw);
  const hours = candlesFrom(hourRaw);
  const last = minutes[minutes.length - 1];
  if (last === undefined) {
    return {
      price: null,
      ret_5m: null,
      ret_15m: null,
      ret_60m: null,
      ret_24h: null,
      volatility_60m: null,
      volume_15m_usd: 0,
      volume_60m_usd: 0,
      volume_trend: null,
      active_minutes_60m: 0,
    };
  }
  const lastTs = last[0];
  const price = last[4];
  const lastHour = minutes.filter((c) => c[0] > lastTs - 3600);
  const lastQuarter = minutes.filter((c) => c[0] > lastTs - 900);
  const volume60 = lastHour.reduce((sum, c) => sum + c[5], 0);
  const volume15 = lastQuarter.reduce((sum, c) => sum + c[5], 0);

  const logReturns: number[] = [];
  for (let i = 1; i < lastHour.length; i++) {
    const prev = lastHour[i - 1]![4];
    const cur = lastHour[i]![4];
    if (prev > 0 && cur > 0) logReturns.push(Math.log(cur / prev));
  }
  const mean = logReturns.reduce((s, r) => s + r, 0) / (logReturns.length || 1);
  const volatility =
    logReturns.length >= 2
      ? Math.sqrt(logReturns.reduce((s, r) => s + (r - mean) ** 2, 0) / (logReturns.length - 1))
      : null;

  const hourLast = hours[hours.length - 1];
  return {
    price: sig(price),
    ret_5m: sig(ret(price, priceAt(minutes, lastTs - 300))),
    ret_15m: sig(ret(price, priceAt(minutes, lastTs - 900))),
    ret_60m: sig(ret(price, priceAt(minutes, lastTs - 3600))),
    ret_24h: sig(
      hourLast === undefined ? null : ret(hourLast[4], priceAt(hours, hourLast[0] - 86_400, 3600)),
    ),
    volatility_60m: sig(volatility),
    volume_15m_usd: sig(volume15) ?? 0,
    volume_60m_usd: sig(volume60) ?? 0,
    volume_trend: volume60 > 0 ? sig(volume15 / 15 / (volume60 / 60)) : null,
    active_minutes_60m: lastHour.length,
  };
}

function txCounts(value: unknown): TxCounts {
  const o = obj(value);
  return {
    buys: num(o.buys) ?? 0,
    sells: num(o.sells) ?? 0,
    buyers: num(o.buyers) ?? 0,
    sellers: num(o.sellers) ?? 0,
  };
}

/** Buying and selling pressure: pool transaction counts, recent trades and top traders' PnL. */
export function digestFlow(poolRaw: unknown, tradesRaw: unknown, tradersRaw: unknown): FlowDigest {
  const pool = attributes(poolRaw);
  const tx = obj(pool.transactions);
  const volume = obj(pool.volume_usd);
  const change = obj(pool.price_change_percentage);

  const trades = arr(obj(tradesRaw).data)
    .map((t) => obj(obj(t).attributes))
    .filter((t) => t.is_anomalous !== true);
  let buyUsd = 0;
  let sellUsd = 0;
  let buys = 0;
  let largest = 0;
  for (const t of trades) {
    const usd = num(t.volume_in_usd) ?? 0;
    largest = Math.max(largest, usd);
    if (t.kind === "buy") {
      buyUsd += usd;
      buys++;
    } else if (t.kind === "sell") {
      sellUsd += usd;
    }
  }

  const pnl = arr(attributes(tradersRaw).traders)
    .map((t) => num(obj(t).realized_pnl_usd))
    .filter((x): x is number => x !== null);
  const positive = pnl.filter((x) => x > 0).sort((a, b) => b - a);
  const positiveSum = positive.reduce((s, x) => s + x, 0);

  return {
    tx_m5: txCounts(tx.m5),
    tx_h1: txCounts(tx.h1),
    volume_m5_usd: sig(num(volume.m5)),
    volume_h1_usd: sig(num(volume.h1)),
    price_change_m5_pct: sig(num(change.m5)),
    price_change_h1_pct: sig(num(change.h1)),
    price_change_h6_pct: sig(num(change.h6)),
    trades_n: trades.length,
    net_buy_usd: sig(buyUsd - sellUsd) ?? 0,
    buy_share: trades.length > 0 ? sig(buys / trades.length) : null,
    largest_trade_usd: sig(largest) ?? 0,
    top_traders_profitable: positive.length,
    top3_pnl_share:
      positiveSum > 0 ? sig(positive.slice(0, 3).reduce((s, x) => s + x, 0) / positiveSum) : null,
  };
}

/** Holder concentration and CoinGecko's own scores. Liquidity-pool holders are excluded. */
export function digestSafety(infoRaw: unknown, holdersRaw: unknown): SafetyDigest {
  const info = attributes(infoRaw);
  const holders = obj(info.holders);
  const distribution = obj(holders.distribution_percentage);
  const topHolders = arr(attributes(holdersRaw).holders)
    .map((h) => obj(h))
    .filter((h) => h.label !== "LP")
    .map((h) => num(h.percentage) ?? 0);

  return {
    gt_score: sig(num(info.gt_score)),
    holder_count: num(holders.count),
    top10_pct: sig(num(distribution.top_10)),
    top10_ex_lp_pct: sig(topHolders.reduce((s, x) => s + x, 0)) ?? 0,
    top_holder_ex_lp_pct: sig(Math.max(0, ...topHolders)) ?? 0,
    dev_holding_pct: sig(num(info.developer_holding_percentage)),
    is_honeypot: typeof info.is_honeypot === "string" ? info.is_honeypot : null,
  };
}
