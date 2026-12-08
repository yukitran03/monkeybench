import { brier, costThreshold, monkeySeed, permute } from "@monkeybench/core";

/**
 * A made-up hour for the method page's figures, scored with the real functions. The team gives
 * its highest probabilities to the two tokens that went up, so no shuffle can do better than it.
 */
export const DEMO = {
  tokens: [
    { symbol: "KOI", p: 0.64, y: 1 as const },
    { symbol: "ZAP", p: 0.22, y: 0 as const },
    { symbol: "MOCHI", p: 0.72, y: 1 as const },
    { symbol: "FERN", p: 0.12, y: 0 as const },
    { symbol: "GLOW", p: 0.31, y: 0 as const },
  ],
};

const SEED = "6d6f6e6b65792d64656d6f2d73656564"; // "monkey-demo-seed"

/** The team's Brier for the hour: Σ (p − y)². */
export function teamTotal(): number {
  return DEMO.tokens.reduce((s, t) => s + brier(t.p, t.y), 0);
}

/** One monkey's shuffle of the team's own probabilities over the hour's tokens. */
export function monkeyShuffle(m: number): number[] {
  return permute(
    DEMO.tokens.map((t) => t.p),
    monkeySeed("monkeybench-method-demo", m),
  );
}

/** Each monkey's Brier for the hour. */
export function monkeyTotals(n: number): number[] {
  return Array.from({ length: n }, (_, m) =>
    monkeyShuffle(m).reduce((s, p, i) => s + brier(p, DEMO.tokens[i]!.y), 0),
  );
}

/** Monkeys with a worse total than the team, ties counted half. */
export function beatenBy(team: number, monkeys: readonly number[]): number {
  return monkeys.reduce(
    (n, m) => n + (m > team + 1e-12 ? 1 : Math.abs(m - team) <= 1e-12 ? 0.5 : 0),
    0,
  );
}

/** The cost a call must beat, as pre-registered. */
export const demoCost = (reserveUsd: number) => costThreshold(reserveUsd);

/** The order the grid lights its monkeys in: a fixed shuffle of 0…n−1. */
export function gridOrder(n: number): number[] {
  return permute(
    Array.from({ length: n }, (_, i) => i),
    SEED,
  );
}
