import { sha256Hex } from "./hash";
import { brier, type Outcome } from "./score";

/**
 * Deterministic PRNG (sfc32) seeded from the first 128 bits of a hex seed.
 * Returns numbers in [0, 1). Not for cryptography; only for reproducible shuffles.
 */
export function seededRandom(seedHex: string): () => number {
  if (!/^[0-9a-f]{32,}$/i.test(seedHex))
    throw new Error("seededRandom: seed must be ≥ 32 hex chars");
  let a = parseInt(seedHex.slice(0, 8), 16) >>> 0;
  let b = parseInt(seedHex.slice(8, 16), 16) >>> 0;
  let c = parseInt(seedHex.slice(16, 24), 16) >>> 0;
  let d = parseInt(seedHex.slice(24, 32), 16) >>> 0;
  return () => {
    const t = (((a + b) >>> 0) + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = ((c << 21) | (c >>> 11)) >>> 0;
    c = (c + t) >>> 0;
    return t / 4294967296;
  };
}

/** Fisher–Yates shuffle with a seeded PRNG. Returns a new array. */
export function permute<T>(xs: readonly T[], seedHex: string): T[] {
  const out = [...xs];
  const random = seededRandom(seedHex);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** One committed batch of a variant's calls, in token order. */
export interface MonkeyBatch {
  memoSig: string;
  calls: readonly { p: number; y: Outcome }[];
}

/** The seed of monkey m in a batch: sha256(memoSig + ":" + m). */
export function monkeySeed(memoSig: string, m: number): string {
  return sha256Hex(`${memoSig}:${m}`);
}

/**
 * Cumulative Brier of each of M monkeys. Monkey m shuffles the variant's own p values across the
 * batch's tokens, so it keeps the variant's confidence but loses its information.
 */
export function monkeyCumulativeBriers(batches: readonly MonkeyBatch[], M: number): number[] {
  const calls = batches.reduce((n, batch) => n + batch.calls.length, 0);
  if (calls === 0) throw new Error("monkeyCumulativeBriers: no calls");
  const result: number[] = [];
  for (let m = 0; m < M; m++) {
    let total = 0;
    for (const batch of batches) {
      const order = permute(
        batch.calls.map((_, i) => i),
        monkeySeed(batch.memoSig, m),
      );
      batch.calls.forEach(({ y }, i) => {
        total += brier(batch.calls[order[i]!]!.p, y);
      });
    }
    result.push(total / calls);
  }
  return result;
}

/** One batch for several variants at once: outcomes in token order and each variant's p values. */
export interface SharedMonkeyBatch {
  memoSig: string;
  y: readonly Outcome[];
  ps: Record<string, readonly number[]>;
}

/**
 * Same result as {@link monkeyCumulativeBriers} for every variant, but each monkey's shuffle of a
 * batch is computed once and reused by all variants scored on that batch.
 */
export function sharedMonkeyBriers(
  batches: readonly SharedMonkeyBatch[],
  M: number,
): Record<string, number[]> {
  const totals: Record<string, Float64Array> = {};
  const counts: Record<string, number> = {};
  for (const batch of batches) {
    for (const variant of Object.keys(batch.ps)) {
      totals[variant] ??= new Float64Array(M);
      counts[variant] = (counts[variant] ?? 0) + batch.y.length;
    }
  }
  for (const batch of batches) {
    const indices = batch.y.map((_, i) => i);
    const entries = Object.entries(batch.ps);
    for (let m = 0; m < M; m++) {
      const order = permute(indices, monkeySeed(batch.memoSig, m));
      for (const [variant, ps] of entries) {
        let sum = 0;
        for (let i = 0; i < order.length; i++) sum += (ps[order[i]!]! - batch.y[i]!) ** 2;
        totals[variant]![m]! += sum;
      }
    }
  }
  return Object.fromEntries(
    Object.entries(totals).map(([v, t]) => [v, Array.from(t, (x) => x / counts[v]!)]),
  );
}
