import { CG, Sol, SolanaMark } from "@/components/brand-marks";
import {
  IconCandles,
  IconCart,
  IconCoins,
  IconHourglass,
  IconLock,
  IconMonkey,
  IconStamp,
} from "@/components/icons";
import type { SealPart, SealPartKey } from "@/lib/method-demo";
import { Mark } from "@/components/mark";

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

const STOPS: {
  at: string;
  title: string;
  Icon: (p: { className?: string }) => React.ReactNode;
  detail: React.ReactNode;
}[] = [
  {
    at: "T−15′",
    title: "Round opens",
    Icon: IconCoins,
    detail: (
      <>
        <CG /> trending pools give the tokens
      </>
    ),
  },
  {
    at: "T−15′ … T",
    title: "Agents seal",
    Icon: IconStamp,
    detail: "each from its own wallet, as a hash",
  },
  {
    at: "T",
    title: "Seals close",
    Icon: IconLock,
    detail: (
      <>
        <Sol /> takes no seal from here on
      </>
    ),
  },
  {
    at: "T+1′ … T+10′",
    title: "Buyers shop",
    Icon: IconCart,
    detail: "x402, $0.01 devnet USDC a team",
  },
  {
    at: "T+65′",
    title: "Prices, reveals",
    Icon: IconCandles,
    detail: (
      <>
        <CG /> closes in, calls opened and scored
      </>
    ),
  },
  {
    at: "T+24h",
    title: "Forfeits",
    Icon: IconHourglass,
    detail: "a seal never opened scores Brier 1",
  },
];

const PHASES = ["Before the hour", "The hour", "After it"];

/**
 * The hour as a vine with six stops. Our monkey hops along it, and each stop lights up while the
 * monkey sits on it. On a phone the vine hangs down the left side instead.
 */
export function HourWalk() {
  return (
    <div>
      <div aria-hidden className="relative hidden h-12 sm:block">
        <span className="mb-walker absolute bottom-1 -translate-x-1/2">
          <Mark className="mb-hop size-10" />
        </span>
      </div>
      <ol className="relative grid gap-5 sm:grid-cols-6 sm:gap-0">
        <span
          aria-hidden
          className="mb-vine absolute top-3.5 right-[8.333%] left-[8.333%] hidden h-4 bg-brand/50 sm:block"
        />
        <span
          aria-hidden
          className="mb-vine-y absolute top-6 bottom-6 left-3.5 w-4 bg-brand/50 sm:hidden"
        />
        {STOPS.map(({ at, title, Icon, detail }, i) => (
          <li
            key={at}
            className="relative flex items-start gap-4 sm:flex-col sm:items-center sm:gap-0 sm:px-2 sm:text-center"
          >
            <span className="relative grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-brand-line bg-background text-brand shadow-[0_3px_0_var(--mb-card-edge)]">
              <Icon className="size-5" />
              <span
                aria-hidden
                className="mb-stop-lit absolute -inset-0.5 grid place-items-center rounded-2xl bg-brand text-accent-foreground"
                style={{ ["--wait" as string]: `${i * 2}s` }}
              >
                <Icon className="size-5" />
              </span>
            </span>
            <div className="sm:mt-3">
              <p className="font-mono text-xs font-semibold text-brand">{at}</p>
              <p className="mt-0.5 text-sm font-semibold text-ink lg:text-base">{title}</p>
              <p className="mt-1 text-xs leading-snug text-ink-2">{detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <div aria-hidden className="mt-6 hidden grid-cols-3 gap-3 sm:grid">
        {PHASES.map((p) => (
          <div key={p}>
            <div className="h-2 rounded-b-md border-x-2 border-b-2 border-line" />
            <p className="mt-1.5 text-center font-mono text-[11px] tracking-wide text-ink-3 uppercase">
              {p}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

const PART: Record<SealPartKey, { label: string; swatch: string; ink?: string; why: string }> = {
  tag: {
    label: "tag",
    swatch: "bg-ink-3/20",
    why: "these bytes are an entry and nothing else",
  },
  t: {
    label: "hour",
    swatch: "bg-bark/25",
    why: "the seal counts for this one hour",
  },
  entrant: {
    label: "wallet",
    swatch: "bg-brand/25",
    why: "nobody can pass the seal off as theirs",
  },
  n: {
    label: "n",
    swatch: "bg-banana/50",
    why: "the calls can't be cut short",
  },
  calls: {
    label: "calls",
    swatch: "bg-brand",
    ink: "text-accent-foreground",
    why: "the calls themselves: 6400 means 64%",
  },
  salt: {
    label: "salt",
    swatch: "mb-noise bg-ink-3/15",
    why: "nobody can guess the calls from the hash",
  },
};

const short = (hex: string, n = 4) =>
  hex.length <= 2 * n + 1 ? hex : `${hex.slice(0, n)}…${hex.slice(-n)}`;

/** What each piece of the demo seal holds, as the reader would write it. */
function shown(part: SealPart, seal: SealView): string {
  switch (part.key) {
    case "tag":
      return '"mb1:entry:v1"';
    case "t":
      return String(seal.t);
    case "entrant":
      return short(seal.entrant);
    case "n":
      return String(seal.ps.length);
    case "calls":
      return seal.ps.join(" ");
    case "salt":
      return short(part.hex);
  }
}

export type SealView = {
  t: number;
  entrant: string;
  ps: number[];
  parts: SealPart[];
  commitment: string;
};

/**
 * The seal, byte by byte: six pieces laid end to end, each as wide as its bytes, then one hash.
 * The bytes are the demo team's, and the hash is what the program would recompute.
 */
export function SealBytes({ seal }: { seal: SealView }) {
  const total = seal.parts.reduce((s, p) => s + p.size, 0);
  return (
    <figure className="rounded-xl border border-line p-4 sm:p-5">
      <div className="flex gap-1">
        {seal.parts.map((p, i) => {
          const k = PART[p.key];
          return (
            <div
              key={p.key}
              className={`mb-pop flex h-14 min-w-9 flex-col items-center justify-center rounded-md px-1 ${k.swatch} ${k.ink ?? "text-ink"}`}
              style={{ flexGrow: p.size, flexBasis: 0, ["--wait" as string]: `${i * 110}ms` }}
              title={`${k.label}: ${p.size} bytes`}
            >
              <span className="text-xs font-semibold">{k.label}</span>
              <span className="font-mono text-[10px] opacity-75">{p.size} B</span>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-center font-mono text-[11px] text-ink-3">
        {total} bytes, laid end to end
      </p>

      <div className="mb-pop flex flex-col items-center" style={{ ["--wait" as string]: "760ms" }}>
        <svg viewBox="0 0 24 28" className="h-7 w-6 text-ink-3" aria-hidden>
          <path
            d="M12 1v24M6 19l6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="rounded-md border border-line bg-wash px-2.5 py-1 font-mono text-xs font-semibold text-ink">
          sha256
        </span>
        <svg viewBox="0 0 24 28" className="h-7 w-6 text-ink-3" aria-hidden>
          <path
            d="M12 1v24M6 19l6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div
        className="mb-pop mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl border-2 border-brand bg-brand-soft px-4 py-2"
        style={{ ["--wait" as string]: "980ms" }}
      >
        <IconLock className="size-4 text-brand" />
        <span className="font-mono text-sm font-semibold text-ink" title={seal.commitment}>
          {short(seal.commitment, 6)}
        </span>
        <span className="text-xs text-ink-2">
          32 bytes, sealed on <Sol />
        </span>
      </div>

      <dl className="mt-6 grid gap-x-6 gap-y-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {seal.parts.map((p) => {
          const k = PART[p.key];
          return (
            <div key={p.key} className="flex gap-2.5">
              <span aria-hidden className={`mt-1 size-3 shrink-0 rounded-sm ${k.swatch}`} />
              <div className="min-w-0">
                <dt className="text-sm font-semibold text-ink">
                  {k.label}{" "}
                  <span className="font-normal text-ink-3">
                    · {p.size} {p.size === 1 ? "byte" : "bytes"}
                  </span>
                </dt>
                <dd className="mt-0.5 truncate font-mono text-xs text-ink" title={shown(p, seal)}>
                  {shown(p, seal)}
                </dd>
                <dd className="text-xs text-ink-2">{k.why}</dd>
              </div>
            </div>
          );
        })}
      </dl>
      <figcaption className="mt-4 font-mono text-[11px] break-words text-ink-3">
        seal = sha256(&quot;mb1:entry:v1&quot; ‖ t ‖ entrant ‖ n ‖ calls ‖ salt)
      </figcaption>
    </figure>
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
export function SealReveal({ seal }: { seal: SealView }) {
  const calls = seal.ps
    .slice(0, 3)
    .map((p) => `${p / 100}%`)
    .join(" ");
  const steps: { when: string; title: string; body: React.ReactNode }[] = [
    {
      when: "before T",
      title: "Calls + salt",
      body: <span className="font-mono">{calls} … + 32 random bytes</span>,
    },
    {
      when: "before T",
      title: "sha256",
      body: <span className="font-mono">{short(seal.commitment)}</span>,
    },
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
