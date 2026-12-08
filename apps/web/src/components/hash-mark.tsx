/**
 * Which cells of a 5×5 mark are filled: 15 nibbles spread across the hash pick the left three
 * columns, mirrored to the right. The same hash always draws the same mark.
 */
export function hashCells(hex: string): boolean[] {
  const nibble = (i: number) => parseInt(hex[(i * 4) % hex.length] ?? "0", 16);
  const cells: boolean[] = [];
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 5; col++) {
      const half = col < 3 ? col : 4 - col;
      cells.push(nibble(row * 3 + half) >= 8);
    }
  return cells;
}

/** The sealed batch's hash drawn as a small mark: each hour's seal looks like itself. */
export function HashMark({ hash, size = 44 }: { hash: string; size?: number }) {
  const cells = hashCells(hash);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      role="img"
      aria-label={`Fingerprint of batch ${hash.slice(0, 4)}…${hash.slice(-4)}`}
      className="shrink-0 rounded-xl bg-brand-soft text-brand"
    >
      {cells.map((on, i) =>
        on ? (
          <rect
            key={i}
            x={5 + (i % 5) * 7}
            y={5 + Math.floor(i / 5) * 7}
            width={6}
            height={6}
            rx={1.25}
            fill="currentColor"
          />
        ) : null,
      )}
    </svg>
  );
}
