// How the memory headline (ΔBrier, memory minus no memory, with its 95% interval) is read and drawn.

/** A difference with its sign: "+0.004", "−0.004", and "0.000" when it rounds to nothing. */
export function signed(v: number, digits = 3): string {
  const text = Math.abs(v).toFixed(digits);
  if (Number(text) === 0) return text;
  return `${v > 0 ? "+" : "−"}${text}`;
}

/**
 * An axis centred on zero that holds the point and the interval with room to spare, as a percent
 * of the track's width. An interval with no width still gets a usable scale.
 */
export function ciAxis(
  delta: number,
  lo: number,
  hi: number,
): { span: number; at: (v: number) => number } {
  const span = Math.max(Math.abs(lo), Math.abs(hi), Math.abs(delta)) * 1.3 || 0.01;
  return { span, at: (v) => Math.min(95, Math.max(5, 50 + (v / span) * 45)) };
}

export type MemoryReading = "identical" | "helps" | "hurts" | "unclear";

/** What the interval says: memory helps only if all of it sits below zero. */
export function memoryReading(delta: number, lo: number, hi: number): MemoryReading {
  if (delta === 0 && lo === 0 && hi === 0) return "identical";
  if (hi < 0) return "helps";
  if (lo > 0) return "hurts";
  return "unclear";
}
