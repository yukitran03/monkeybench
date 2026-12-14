/** A bar of a drawn barcode: where it starts and how wide it is, in modules. */
export interface Bar {
  x: number;
  w: number;
}

/**
 * Bars drawn from a code (an account address or a signature), so the same code always gives
 * the same picture: two thin guard bars, one bar per character (1 to 3 modules wide, 1 or 2
 * modules apart, both from the character), and two guard bars again. Decoration, not a
 * scannable symbology: the code itself is printed next to it.
 */
export function barcodeBars(code: string): { bars: Bar[]; width: number } {
  const widths: [number, number][] = [
    [1, 1],
    [1, 2],
  ];
  for (let i = 0; i < code.length; i++) {
    const v = code.charCodeAt(i) + i;
    widths.push([1 + (v % 3), 1 + ((v >> 2) % 2)]);
  }
  widths.push([1, 1], [1, 0]);
  const bars: Bar[] = [];
  let x = 0;
  for (const [w, gap] of widths) {
    bars.push({ x, w });
    x += w + gap;
  }
  const last = bars.at(-1)!;
  return { bars, width: last.x + last.w };
}
