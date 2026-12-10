import { costThreshold, settleCall, type Candle, type Settlement } from "@monkeybench/core";

/**
 * The three cases of the "Up or not" figure, drawn as minute closes of a made-up long-tail token
 * and settled with the real `settleCall`, so each chart's label is what the program would decide.
 * The paths are fixed (seeded), so the server and the browser draw the same lines.
 */

/** A pool holding $50,000: c = max(0.5%, 2 × 0.25% + 2 × 2 × $100 / $50,000) = 1.3%. */
export const DEMO_RESERVE_USD = 50_000;
export const DEMO_PRICE = 0.04172;
const T = 1_796_713_200;
const MINUTES = 60;

export type CaseKey = "up" | "short" | "void";

export interface PriceCase {
  key: CaseKey;
  title: string;
  note: string;
  /** Minute closes from T to T+60′ (61 of them) as returns on the entry; null = no candle. */
  returns: (number | null)[];
  /** The cost the move had to beat. */
  c: number;
  settlement: Settlement;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A random walk of minute returns from 0 at T that ends exactly at `end` at T+60′ (a Brownian
 * bridge), with `vol` the size of a typical one-minute move.
 */
export function minutePath(seed: number, end: number, vol: number): number[] {
  const rnd = mulberry32(seed);
  const gauss = () => {
    const u = Math.max(rnd(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
  };
  const walk = [0];
  for (let k = 1; k <= MINUTES; k++) walk.push(walk[k - 1]! + vol * gauss());
  const last = walk[MINUTES]!;
  return walk.map((w, k) => w - (k / MINUTES) * last + (k / MINUTES) * end);
}

function settle(returns: (number | null)[], c: number): Settlement {
  const candles: Candle[] = [];
  returns.forEach((r, k) => {
    if (r === null) return;
    const close = DEMO_PRICE * (1 + r);
    const open = DEMO_PRICE * (1 + (returns[k - 1] ?? r));
    candles.push([T + 60 * k, open, Math.max(open, close), Math.min(open, close), close, 1]);
  });
  return settleCall(candles, T, c);
}

/** The returns every chart shows, so the three are drawn on one scale. */
export const CHART_LO = -0.016;
export const CHART_HI = 0.032;

/** The first and the last minute of the void chart's gap: 14 minutes without a trade. */
export const VOID_GAP: [number, number] = [24, 37];

export function upOrNotCases(): PriceCase[] {
  const c = costThreshold(DEMO_RESERVE_USD);
  // Seeds picked for paths that tell their case: Up climbs late and clears c; Not enough spends
  // most of the hour above c and falls back inside it by T+60′, since only the exit counts.
  const up = minutePath(792, 0.024, 0.0042);
  const short = minutePath(62, 0.006, 0.0038);
  const quiet = minutePath(75, -0.004, 0.003).map((r, k) =>
    k >= VOID_GAP[0] && k <= VOID_GAP[1] ? null : r,
  );
  return [
    {
      key: "up",
      title: "Up",
      note: "Ends above entry + c",
      returns: up,
      c,
      settlement: settle(up, c),
    },
    {
      key: "short",
      title: "Not enough",
      note: "Ends above entry, but inside c",
      returns: short,
      c,
      settlement: settle(short, c),
    },
    {
      key: "void",
      title: "Void",
      note: "10+ minutes without a candle",
      returns: quiet,
      c,
      settlement: settle(quiet, c),
    },
  ];
}
