const PAD = 10;

/** x of a value on a chart `width` wide; a value outside the range sits at the nearest edge. */
export function pinX(value: number, range: { min: number; max: number }, width: number): number {
  const x = PAD + ((value - range.min) / (range.max - range.min || 1)) * (width - 2 * PAD);
  return Math.min(width - PAD, Math.max(PAD, x));
}

/** A small seeded PRNG (mulberry32), so a page shows the same drop on every render. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], next: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/**
 * Which bin each of `n` falling balls lands in, so the pile matches the histogram: each bin gets
 * its share (largest remainder), in a seeded random order.
 */
export function dropPlan(counts: readonly number[], n: number, seed: number): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total <= 0 || n <= 0) return [];
  const exact = counts.map((c) => (n * c) / total);
  const given = exact.map(Math.floor);
  let left = n - given.reduce((a, b) => a + b, 0);
  const byRemainder = exact
    .map((x, bin) => ({ bin, rest: x - Math.floor(x) }))
    .sort((a, b) => b.rest - a.rest);
  for (const { bin } of byRemainder) {
    if (left-- <= 0) break;
    given[bin]! += 1;
  }
  return shuffle(
    given.flatMap((k, bin) => new Array<number>(k).fill(bin)),
    rng(seed),
  );
}

/** Left (0) or right (1) at each of `rows` pegs, with exactly `bin` rights, in a seeded order. */
export function pathTo(bin: number, rows: number, seed: number): (0 | 1)[] {
  const steps: (0 | 1)[] = [];
  for (let i = 0; i < rows; i++) steps.push(i < bin ? 1 : 0);
  return shuffle(steps, rng(seed));
}
