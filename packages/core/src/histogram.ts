/**
 * Counts values into `bins` equal-width bins over [min, max]. Values below min land in the first
 * bin and values at or above max in the last, so every value is counted once.
 */
export function histogram(
  values: readonly number[],
  bins: number,
  min: number,
  max: number,
): number[] {
  const counts = new Array<number>(bins).fill(0);
  const width = (max - min) / bins;
  for (const v of values) {
    const i = width > 0 ? Math.floor((v - min) / width) : 0;
    counts[Math.min(bins - 1, Math.max(0, i))]!++;
  }
  return counts;
}
