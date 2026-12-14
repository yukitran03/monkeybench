/** A small seeded generator (mulberry32), so a field can be typed again from its seed. */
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

/** One thing a monkey types: up, down, or a probability with two decimals. */
export function monkeyGlyph(r: () => number): string {
  const pick = r();
  if (pick < 0.3) return "▲";
  if (pick < 0.6) return "▼";
  return `0.${String(Math.floor(r() * 100)).padStart(2, "0")}`;
}

/** `count` things 1,000 monkeys might type, the same for the same seed. */
export function monkeyGlyphs(seed: number, count: number): string[] {
  const r = rng(seed);
  return Array.from({ length: count }, () => monkeyGlyph(r));
}

export { rng as monkeyRng };
