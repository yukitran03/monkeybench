import { sha256Hex } from "./hash";
import { seededRandom } from "./monkeys";
import { brier, type Pair } from "./score";

/**
 * Percentile bootstrap CI (2.5%, 97.5%) for the paired ΔBrier, resampling whole batches,
 * because calls in the same hour move together.
 */
export function bootstrapCI(
  pairs: readonly Pair[],
  B: number,
  seedHex: string,
): { lo: number; hi: number } {
  const byBatch = new Map<number, number[]>();
  for (const { pOn, pOff, y, batch } of pairs) {
    const diffs = byBatch.get(batch) ?? [];
    diffs.push(brier(pOn, y) - brier(pOff, y));
    byBatch.set(batch, diffs);
  }
  const groups = [...byBatch.values()];
  if (groups.length === 0) throw new Error("bootstrapCI: no pairs");
  const means: number[] = [];
  for (let b = 0; b < B; b++) {
    const random = seededRandom(sha256Hex(`${seedHex}:${b}`));
    let sum = 0;
    let count = 0;
    for (let k = 0; k < groups.length; k++) {
      const group = groups[Math.floor(random() * groups.length)]!;
      for (const diff of group) sum += diff;
      count += group.length;
    }
    means.push(sum / count);
  }
  means.sort((x, y) => x - y);
  return { lo: means[Math.floor(0.025 * (B - 1))]!, hi: means[Math.ceil(0.975 * (B - 1))]! };
}
