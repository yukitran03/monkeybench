const PAD = 10;

/** x of a value on a chart `width` wide; a value outside the range sits at the nearest edge. */
export function pinX(value: number, range: { min: number; max: number }, width: number): number {
  const x = PAD + ((value - range.min) / (range.max - range.min || 1)) * (width - 2 * PAD);
  return Math.min(width - PAD, Math.max(PAD, x));
}
