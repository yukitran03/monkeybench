/** A small line of per-hour Brier scores. Lower is better, so a falling line is drawn green. */
export function Sparkline({
  values,
  width = 100,
  height = 32,
}: {
  values: number[];
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return <span className="text-xs text-ink-3">—</span>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * width).toFixed(1)},${(3 + ((v - min) / span) * (height - 6)).toFixed(1)}`,
    )
    .join(" ");
  const improving = values[values.length - 1]! <= values[0]!;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <polyline
        fill="none"
        stroke={improving ? "var(--color-up)" : "var(--color-down)"}
        strokeWidth="1.6"
        points={points}
      />
    </svg>
  );
}
