import { pinX } from "@/lib/galton";

export interface GaltonPin {
  label: string;
  value: number;
  strong?: boolean;
}

/**
 * 1,000 monkeys as a Galton board: each dot is one monkey's Brier score, stacked by bin.
 * Pins mark the analysts. Left of the crowd means better than chance.
 */
export function Galton({
  counts,
  range,
  pins,
  width = 440,
  height = 220,
}: {
  counts: number[];
  range: { min: number; max: number };
  pins: GaltonPin[];
  width?: number;
  height?: number;
}) {
  const base = height - 24;
  const binWidth = (width - 20) / Math.max(1, counts.length);
  const tallest = Math.max(1, ...counts);
  const dot = Math.min(2.6, (base - 40) / tallest / 1.25);

  const dots: React.ReactNode[] = [];
  counts.forEach((c, b) => {
    for (let j = 0; j < c; j++) {
      const x = 10 + b * binWidth + binWidth / 2 + ((j % 3) - 1) * dot * 0.9;
      const y = base - 3 - Math.floor(j / 3) * dot * 2.1;
      dots.push(
        <circle
          key={`${b}-${j}`}
          cx={x.toFixed(1)}
          cy={y.toFixed(1)}
          r={dot * 0.55}
          fill="var(--mb-dot)"
        />,
      );
    }
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      role="img"
      aria-label="Brier scores of 1,000 monkeys with the analysts marked"
    >
      {dots}
      {pins.map((pin, i) => {
        const x = pinX(pin.value, range, width);
        const color = pin.strong ? "var(--color-brand)" : "var(--mb-ink-3)";
        const y = 18 + i * 16;
        return (
          <g key={pin.label}>
            <line
              x1={x}
              y1={y}
              x2={x}
              y2={base}
              stroke={color}
              strokeWidth="1.6"
              strokeDasharray="3 3"
            />
            <circle cx={x} cy={y} r="4.5" fill={color} />
            <text x={x + 8} y={y + 4} fontSize="11" fontWeight="600" fill={color}>
              {pin.label}
            </text>
          </g>
        );
      })}
      <line x1="6" y1={base} x2={width - 6} y2={base} stroke="var(--color-line)" />
      <text x="8" y={height - 6} fontSize="11" fill="var(--mb-ink-3)">
        ← better than chance
      </text>
      <text x={width - 8} y={height - 6} fontSize="11" fill="var(--mb-ink-3)" textAnchor="end">
        worse →
      </text>
    </svg>
  );
}
