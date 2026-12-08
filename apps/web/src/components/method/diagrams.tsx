import { CoinGeckoMark, SolanaMark } from "@/components/brand-marks";
import { IconAgent, IconMonkey, IconStamp } from "@/components/icons";

/** A formula set apart, with what each symbol means. */
export function Formula({
  children,
  where,
}: {
  children: React.ReactNode;
  where?: [string, React.ReactNode][];
}) {
  return (
    <div className="rounded-md border border-line bg-wash px-4 py-3">
      <p className="font-mono text-[0.95rem] text-ink">{children}</p>
      {where ? (
        <dl className="mt-2 grid gap-x-3 gap-y-0.5 text-xs text-ink-2 sm:grid-cols-[auto_1fr]">
          {where.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-mono text-ink">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

const STOPS: { at: string; title: string; who: React.ReactNode }[] = [
  { at: "T−15′", title: "Round opens", who: <CoinGeckoMark className="h-5" /> },
  { at: "T−15′…T", title: "Agents seal", who: <IconAgent className="size-5 text-ink" /> },
  { at: "T", title: "Seals close", who: <SolanaMark className="h-3.5" /> },
  {
    at: "T+1′",
    title: "Buyers shop",
    who: <span className="font-mono text-[10px] font-bold text-ink">x402</span>,
  },
  { at: "T+65′", title: "Prices, reveals", who: <CoinGeckoMark className="h-5" /> },
  { at: "T+24h", title: "Forfeits", who: <IconStamp className="size-5 text-ink" /> },
];

/** The hour as a ruler, with our monkey walking it stop by stop. */
export function HourWalk() {
  return (
    <div className="px-3">
      <div className="relative h-14">
        <span aria-hidden className="absolute top-12 right-0 left-0 h-px bg-line" />
        <img
          src="/brand/mark.svg"
          alt=""
          aria-hidden
          className="mb-walker absolute top-0 size-10 -translate-x-1/2"
        />
      </div>
      <ol className="grid grid-cols-6 gap-2">
        {STOPS.map((s) => (
          <li key={s.at} className="relative flex flex-col items-start">
            <span
              aria-hidden
              className="mb-2 block size-2.5 rounded-full border-2 border-brand bg-background"
            />
            <span className="grid h-6 place-items-center">{s.who}</span>
            <p className="mt-1 font-mono text-[11px] text-brand">{s.at}</p>
            <p className="text-xs leading-snug font-semibold text-ink sm:text-sm">{s.title}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Three small charts, from T (left) to T+60′ (right): the entry price, the band the cost adds
 * on top, and where the price ends.
 */
export function UpOrNot() {
  const cases = [
    {
      title: "Up",
      note: "Ends above entry + c: y = 1",
      path: "M8 74 L40 70 L72 62 L104 66 L136 44 L168 36 L192 30",
      ok: true,
    },
    {
      title: "Not enough",
      note: "Ends above entry but inside c: y = 0",
      path: "M8 74 L40 78 L72 70 L104 72 L136 64 L168 62 L192 60",
      ok: false,
    },
    {
      title: "Void",
      note: "10+ minutes without a candle: not scored",
      path: "M8 74 L40 70 L60 72 M112 66 L136 70 L168 64 L192 68",
      ok: null,
    },
  ] as const;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {cases.map((c, i) => (
        <figure key={c.title} className="rounded-md border border-line p-3">
          <svg
            viewBox="0 0 200 110"
            className="h-auto w-full"
            role="img"
            aria-label={`${c.title}: ${c.note}`}
          >
            <rect
              x="8"
              y="48"
              width="184"
              height="26"
              fill="var(--color-brand)"
              fillOpacity="0.08"
            />
            <line
              x1="8"
              x2="192"
              y1="74"
              y2="74"
              stroke="var(--color-ink-3)"
              strokeDasharray="3 3"
            />
            <line
              x1="8"
              x2="192"
              y1="48"
              y2="48"
              stroke="var(--color-brand)"
              strokeDasharray="3 3"
            />
            <text x="190" y="86" textAnchor="end" fontSize="9" fill="var(--color-ink-3)">
              entry
            </text>
            <text x="190" y="44" textAnchor="end" fontSize="9" fill="var(--color-brand)">
              entry + c
            </text>
            {c.ok === null ? (
              <rect
                x="64"
                y="20"
                width="44"
                height="76"
                fill="var(--color-down)"
                fillOpacity="0.07"
              />
            ) : null}
            <path
              d={c.path}
              fill="none"
              stroke={
                c.ok === false
                  ? "var(--color-ink-2)"
                  : c.ok
                    ? "var(--color-brand)"
                    : "var(--color-ink-3)"
              }
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mb-draw"
              style={{ ["--wait" as string]: `${i * 250}ms` }}
            />
            <text x="8" y="104" fontSize="9" fill="var(--color-ink-3)">
              T
            </text>
            <text x="192" y="104" textAnchor="end" fontSize="9" fill="var(--color-ink-3)">
              T+60′
            </text>
          </svg>
          <figcaption className="mt-2">
            <p className="text-sm font-semibold text-ink">{c.title}</p>
            <p className="text-xs text-ink-2">{c.note}</p>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/** Where a team's record lands: monkeys beaten, read against the verdict's zones. */
export function VerdictGauge() {
  const zones = [
    { label: "Worse than luck", range: "0–10", width: "16%", cls: "bg-down/15 text-down" },
    { label: "No edge yet", range: "11–989", width: "66%", cls: "bg-wash text-ink-2" },
    { label: "Skilled", range: "990–1,000", width: "18%", cls: "bg-brand text-accent-foreground" },
  ];
  return (
    <div>
      <div className="flex overflow-hidden rounded-md border border-line">
        {zones.map((z) => (
          <div key={z.label} className={`px-3 py-3 ${z.cls}`} style={{ width: z.width }}>
            <p className="text-sm font-semibold">{z.label}</p>
            <p className="font-mono text-xs opacity-80">{z.range} monkeys beaten</p>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-1 text-ink-3" aria-hidden>
        {Array.from({ length: 12 }, (_, i) => (
          <IconMonkey key={i} className="size-4" />
        ))}
        <span className="ml-2 text-xs">the scale is squeezed: 990 is the last 1%</span>
      </div>
      <ul className="mt-4 grid gap-2 text-sm text-ink-2 sm:grid-cols-2">
        <li className="rounded-md border border-dashed border-line px-3 py-2">
          <b className="text-ink">Too early</b> under 24 revealed hours, whatever the number.
        </li>
        <li className="rounded-md bg-warning/15 px-3 py-2">
          <b className="text-warn-ink">Incomplete</b> a sealed hour was forfeited: bad hours could
          hide.
        </li>
      </ul>
    </div>
  );
}

/** Commit, then reveal: what the program checks, step by step, lit in turn. */
export function SealReveal() {
  const steps: { when: string; title: string; body: React.ReactNode }[] = [
    {
      when: "before T",
      title: "Calls + salt",
      body: <span className="font-mono">62% 15% 71% … + 32 random bytes</span>,
    },
    { when: "before T", title: "sha256", body: <span className="font-mono">a913…30b5</span> },
    {
      when: "before T",
      title: "Sealed",
      body: (
        <span className="inline-flex items-center gap-1.5">
          <SolanaMark className="h-3" /> one seal per team and hour
        </span>
      ),
    },
    { when: "T+65′", title: "Reveal", body: "the calls and the salt, in the open" },
    {
      when: "T+65′",
      title: "Checked, scored",
      body: "same hash? then Brier and 1,000 monkeys, in the program",
    },
  ];
  return (
    <ol className="grid gap-2 sm:grid-cols-5">
      {steps.map((s, i) => (
        <li
          key={s.title}
          className="mb-step rounded-md border border-line p-3"
          style={{ ["--wait" as string]: `${i * 1.5}s` }}
        >
          <p className="font-mono text-[10px] text-ink-3 uppercase">{s.when}</p>
          <p className="mt-0.5 text-sm font-semibold text-ink">{s.title}</p>
          <p className="mt-1 text-xs text-ink-2">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}
