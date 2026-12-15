"use client";

import { Label, Slider, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { IconMonkey } from "@/components/icons";

/** Adds "is-on" once the element has been on screen, so its CSS animations start there. */
export function OnScreen({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const on = useOnScreen(ref);
  return (
    <div ref={ref} className={`${className} ${on ? "is-on" : ""}`}>
      {children}
    </div>
  );
}

function useOnScreen(ref: React.RefObject<Element | null>): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (el === null || on) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setOn(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, on]);
  return on;
}

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts from 0 to `to` over `ms` once `start` is true. */
function useCount(to: number, ms: number, start: boolean): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!start) return;
    if (reducedMotion()) {
      setN(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setN(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, start]);
  return n;
}

const COLS = 40;
const CELL = 14;
const GRID_MS = 2600;
/** How far the pointer reaches, in grid units (a cell is 14), and how hard it pushes. */
const REACH = 64;
const PUSH = 11;
const GROW = 0.7;
const WAKE = "#8a5a2b";

/**
 * Moves each head toward where the pointer pushes it, on a spring: near the pointer the heads
 * grow and step aside, and the grey ones (monkeys the team did not beat) wake up brown. It writes
 * to the DOM directly, frame by frame, so 1,000 heads stay smooth without React redrawing them.
 */
function usePointerField(
  svgRef: React.RefObject<SVGSVGElement | null>,
  heads: React.RefObject<(SVGUseElement | null)[]>,
  lit: (i: number) => boolean,
  total: number,
) {
  useEffect(() => {
    const svg = svgRef.current;
    if (svg === null || reducedMotion()) return;
    const n = total;
    const x = new Float32Array(n),
      y = new Float32Array(n),
      sc = new Float32Array(n).fill(1);
    const vx = new Float32Array(n),
      vy = new Float32Array(n),
      vs = new Float32Array(n);
    const woke = new Uint8Array(n);
    let px = -1e4,
      py = -1e4,
      raf = 0,
      running = false;

    const frame = () => {
      let moving = false;
      for (let i = 0; i < n; i++) {
        const cx = (i % COLS) * CELL + CELL / 2;
        const cy = Math.floor(i / COLS) * CELL + CELL / 2;
        const dx = cx - px,
          dy = cy - py;
        const d = Math.hypot(dx, dy);
        let tx = 0,
          ty = 0,
          ts = 1;
        if (d < REACH) {
          const k = (1 - d / REACH) ** 2;
          tx = d > 0 ? (dx / d) * PUSH * k : 0;
          ty = d > 0 ? (dy / d) * PUSH * k : 0;
          ts = 1 + GROW * k;
        }
        vx[i] = (vx[i]! + (tx - x[i]!) * 0.18) * 0.72;
        vy[i] = (vy[i]! + (ty - y[i]!) * 0.18) * 0.72;
        vs[i] = (vs[i]! + (ts - sc[i]!) * 0.18) * 0.72;
        const still =
          Math.abs(vx[i]!) < 0.01 &&
          Math.abs(vy[i]!) < 0.01 &&
          Math.abs(vs[i]!) < 0.001 &&
          Math.abs(tx - x[i]!) < 0.02 &&
          Math.abs(ty - y[i]!) < 0.02 &&
          Math.abs(ts - sc[i]!) < 0.002;
        const el = heads.current[i];
        if (!still) {
          moving = true;
          x[i] = x[i]! + vx[i]!;
          y[i] = y[i]! + vy[i]!;
          sc[i] = sc[i]! + vs[i]!;
          if (el)
            el.style.transform = `translate(${x[i]!.toFixed(2)}px, ${y[i]!.toFixed(2)}px) scale(${sc[i]!.toFixed(3)})`;
        }
        const wake = d < REACH * 0.8 && !lit(i);
        if (el && wake !== (woke[i] === 1)) {
          woke[i] = wake ? 1 : 0;
          el.style.fill = wake ? WAKE : "";
        }
      }
      if (moving) raf = requestAnimationFrame(frame);
      else running = false;
    };
    const kick = () => {
      if (!running) {
        running = true;
        raf = requestAnimationFrame(frame);
      }
    };
    const move = (e: PointerEvent) => {
      const r = svg.getBoundingClientRect();
      const vb = svg.viewBox.baseVal;
      px = ((e.clientX - r.left) / r.width) * vb.width;
      py = ((e.clientY - r.top) / r.height) * vb.height;
      kick();
    };
    const leave = () => {
      px = -1e4;
      py = -1e4;
      kick();
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerleave", leave);
    return () => {
      svg.removeEventListener("pointermove", move);
      svg.removeEventListener("pointerleave", leave);
      cancelAnimationFrame(raf);
    };
  }, [svgRef, heads, lit, total]);
}

/**
 * 1,000 monkeys as a field of small heads. The ones the team beats light up green, in a shuffled
 * order, while the count runs up to the total. Point at the field and the monkeys move.
 */
export function MonkeyGrid({
  order,
  beaten,
  total,
}: {
  order: number[];
  beaten: number;
  total: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const heads = useRef<(SVGUseElement | null)[]>([]);
  const on = useOnScreen(ref);
  const count = useCount(beaten, GRID_MS, on);
  const [rank] = useState(() => new Map(order.slice(0, beaten).map((cell, i) => [cell, i])));
  const [lit] = useState(() => (i: number) => rank.has(i));
  usePointerField(svgRef, heads, lit, total);
  const rows = Math.ceil(total / COLS);
  return (
    <div ref={ref} className={on ? "is-on" : ""}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${COLS * CELL} ${rows * CELL}`}
        className="h-auto w-full cursor-crosshair overflow-visible"
        role="img"
        aria-label={`${beaten} of ${total} monkeys beaten`}
      >
        <defs>
          <symbol id="mb-monkey-head" viewBox="0 0 14 14">
            <circle cx="2.7" cy="7.4" r="2.1" />
            <circle cx="11.3" cy="7.4" r="2.1" />
            <circle cx="7" cy="7.2" r="4.7" />
            <ellipse cx="7" cy="9.1" rx="2.6" ry="1.8" fill="#fff" fillOpacity="0.5" />
          </symbol>
        </defs>
        {Array.from({ length: total }, (_, i) => {
          const r = rank.get(i);
          return (
            <use
              key={i}
              ref={(el) => {
                heads.current[i] = el;
              }}
              href="#mb-monkey-head"
              x={(i % COLS) * CELL}
              y={Math.floor(i / COLS) * CELL}
              width={CELL}
              height={CELL}
              className={`mb-head mb-light ${r === undefined ? "" : "lit"}`}
              style={
                r === undefined
                  ? undefined
                  : ({
                      ["--wait" as string]: `${Math.round((r / beaten) * GRID_MS)}ms`,
                    } as React.CSSProperties)
              }
            />
          );
        })}
      </svg>
      <p className="mt-3 font-mono text-sm text-ink-2" aria-hidden>
        <span className="text-2xl font-semibold text-brand tabular-nums">{count}</span> of{" "}
        {total.toLocaleString("en-US")} monkeys beaten
        <span className="ml-3 text-xs text-ink-3">point at them</span>
      </p>
    </div>
  );
}

export interface ShuffleData {
  tokens: { symbol: string; y: 0 | 1 }[];
  team: number[];
  teamTotal: number;
  /** The first monkeys' shuffles of the team's probabilities, with their totals. */
  shuffles: { ps: number[]; total: number }[];
  /** Every distinct monkey total over the 1,000, with how many monkeys got it. */
  histogram: { total: number; count: number }[];
  beaten: number;
}

const pct = (p: number) => `${Math.round(p * 100)}%`;

/**
 * One monkey at a time takes the team's own cards and deals them to other tokens. Same cards,
 * same confidence; only the knowledge of which token is which is gone.
 */
export function MonkeyShuffle({ data }: { data: ShuffleData }) {
  const ref = useRef<HTMLDivElement>(null);
  const on = useOnScreen(ref);
  const [m, setM] = useState(0);
  useEffect(() => {
    if (!on || reducedMotion()) return;
    const id = setInterval(() => setM((x) => (x + 1) % data.shuffles.length), 2200);
    return () => clearInterval(id);
  }, [on, data.shuffles.length]);
  const monkey = data.shuffles[m]!;
  const n = data.tokens.length;
  const verdict =
    monkey.total > data.teamTotal + 1e-9
      ? "worse"
      : monkey.total < data.teamTotal - 1e-9
        ? "better"
        : "tied";
  const maxCount = Math.max(...data.histogram.map((h) => h.count));
  // A column holds one total, or a range of them on a real hour: mark the one nearest.
  const nearest = (v: number) =>
    data.histogram.reduce(
      (best, h, i) =>
        Math.abs(h.total - v) < Math.abs(data.histogram[best]!.total - v) ? i : best,
      0,
    );
  const teamColumn = nearest(data.teamTotal);
  const nowColumn = nearest(monkey.total);

  return (
    <div ref={ref} className="space-y-6">
      <div className="overflow-x-auto">
        <div
          className="grid min-w-[30rem] gap-y-3"
          style={{ gridTemplateColumns: `7.5rem repeat(${n}, 1fr)` }}
        >
          <span />
          {data.tokens.map((t) => (
            <div key={t.symbol} className="text-center">
              <p className="font-mono text-xs font-semibold text-ink">{t.symbol}</p>
              <p
                className={`mt-1 font-mono text-[11px] ${t.y === 1 ? "text-brand" : "text-ink-3"}`}
              >
                {t.y === 1 ? "▲ went up" : "▽ did not"}
              </p>
            </div>
          ))}

          <p className="self-center text-sm font-semibold text-ink">The team</p>
          {data.team.map((p, i) => (
            <div
              key={i}
              className="mx-1 rounded-md border border-brand bg-brand-soft py-2 text-center font-mono text-sm text-brand"
            >
              {pct(p)}
            </div>
          ))}

          <p className="flex items-center gap-1.5 self-center text-sm font-semibold text-ink">
            <IconMonkey className="size-5 text-[#8a5a2b]" />
            Monkey #{m + 1}
          </p>
          <div className="relative col-span-full col-start-2 h-10">
            {data.team.map((p) => {
              const col = monkey.ps.indexOf(p);
              return (
                <div
                  key={p}
                  className="absolute top-0 h-10 px-1 transition-[left] duration-700 ease-in-out motion-reduce:transition-none"
                  style={{ left: `${(col / n) * 100}%`, width: `${100 / n}%` }}
                >
                  <div className="h-full rounded-md border border-line bg-wash py-2 text-center font-mono text-sm text-ink">
                    {pct(p)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-sm">
        <span>
          team <b className="text-brand">{data.teamTotal.toFixed(2)}</b>
        </span>
        <span>
          monkey #{m + 1} <b className="text-ink">{monkey.total.toFixed(2)}</b>
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
            verdict === "worse"
              ? "bg-brand-soft text-brand"
              : verdict === "tied"
                ? "bg-wash text-ink-2"
                : "bg-down/10 text-down"
          }`}
        >
          {verdict === "worse"
            ? "the team beats it"
            : verdict === "tied"
              ? "a tie: counts half"
              : "it beats the team"}
        </span>
        <button
          type="button"
          onClick={() => setM((x) => (x + 1) % data.shuffles.length)}
          className="press ml-auto rounded-md border border-line px-3 py-1 text-xs font-semibold text-ink hover:border-brand"
        >
          Next monkey
        </button>
      </div>

      <figure>
        <div className="flex h-36 items-end gap-1.5 border-b border-line">
          {data.histogram.map((h, i) => {
            const isTeam = i === teamColumn;
            const isNow = i === nowColumn;
            return (
              <div key={h.total} className="flex flex-1 flex-col items-center justify-end gap-1">
                <span className="font-mono text-[10px] text-ink-3">{h.count}</span>
                <div
                  className={`w-full rounded-t-sm transition-colors ${
                    isTeam ? "bg-brand" : isNow ? "bg-[#8a5a2b]" : "bg-line"
                  }`}
                  style={{ height: `${Math.max(4, (h.count / maxCount) * 100)}%` }}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[10px] text-ink-3">
          <span>better (lower Brier)</span>
          <span>worse</span>
        </div>
        <figcaption className="mt-3 text-sm text-ink-2">
          All 1,000 monkeys of this hour, by total. The green bar is where the team itself lands:{" "}
          <b className="text-ink">{data.beaten}</b> of 1,000 monkeys do worse, ties counted half.
        </figcaption>
      </figure>
    </div>
  );
}

/** The three readings that matter on the 0–1 line, keyed under it. */
const BRIER_KEY = [
  { at: "0", text: "Perfect: sure and right" },
  { at: "0.25", text: "A coin flip: 50% on every call" },
  { at: "1", text: "Sure and wrong" },
];

const BRIER_TONE = {
  good: {
    verdict: "Better than a coin flip",
    score: "text-brand-dark dark:text-up",
    chip: "bg-up/10 text-brand-dark dark:text-up",
    dot: "bg-up",
  },
  even: {
    verdict: "Exactly a coin flip",
    score: "text-ink",
    chip: "bg-banana/20 text-ink",
    dot: "bg-banana",
  },
  bad: {
    verdict: "Worse than a coin flip",
    score: "text-down",
    chip: "bg-down/10 text-down",
    dot: "bg-down",
  },
};

/** Try a call: pick the probability and what happened, and see its Brier. */
export function BrierDemo() {
  const [p, setP] = useState(70);
  const [up, setUp] = useState(true);
  const y = up ? 1 : 0;
  const b = (p / 100 - y) ** 2;
  const tone = BRIER_TONE[b === 0.25 ? "even" : b < 0.25 ? "good" : "bad"];
  return (
    <div className="grid gap-6 rounded-md border border-line p-4 sm:p-5 md:grid-cols-[1fr_1fr] md:gap-10">
      <div className="space-y-6">
        <Slider
          value={p}
          onChange={(v) => {
            if (typeof v === "number") setP(v);
          }}
          minValue={0}
          maxValue={100}
          step={1}
          className="w-full"
        >
          <Label className="eyebrow">Your call: chance it goes up</Label>
          <Slider.Output className="font-mono text-2xl leading-none text-ink">
            {({ state }) => `${state.values[0]}%`}
          </Slider.Output>
          <Slider.Track className="mt-2">
            <Slider.Fill />
            <Slider.Thumb />
          </Slider.Track>
          <Slider.Marks className="font-mono">
            <Slider.Mark value={0}>0%</Slider.Mark>
            <Slider.Mark value={50}>50%</Slider.Mark>
            <Slider.Mark value={100}>100%</Slider.Mark>
          </Slider.Marks>
        </Slider>
        <div>
          <p id="brier-outcome" className="eyebrow">
            What happened
          </p>
          <ToggleButtonGroup
            aria-labelledby="brier-outcome"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={new Set([up ? "up" : "down"])}
            onSelectionChange={(keys) => setUp(keys.has("up"))}
            size="sm"
            className="mt-2"
          >
            <ToggleButton id="up">Went up</ToggleButton>
            <ToggleButton id="down">
              <ToggleButtonGroup.Separator />
              Did not
            </ToggleButton>
          </ToggleButtonGroup>
        </div>
      </div>
      <div className="flex flex-col justify-between gap-6">
        <div>
          <p className="eyebrow">Its Brier</p>
          <p className="mt-3 font-mono text-sm text-ink-3 tabular-nums">
            ({(p / 100).toFixed(2)} − {y})²
          </p>
          <p className={`mt-1 font-mono text-5xl leading-none tabular-nums ${tone.score}`}>
            {b.toFixed(3)}
          </p>
          <p
            aria-live="polite"
            className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${tone.chip}`}
          >
            <span aria-hidden className={`size-1.5 rounded-full ${tone.dot}`} />
            {tone.verdict}
          </p>
        </div>
        <div>
          <div aria-hidden>
            <div className="relative">
              <div className="h-2 rounded-full bg-[linear-gradient(to_right,var(--mb-up),var(--mb-banana)_25%,var(--mb-down))] opacity-70" />
              <span className="absolute -top-1 left-1/4 h-4 w-px bg-ink-3" />
              <span
                className={`absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background shadow-sm transition-[left] duration-300 motion-reduce:transition-none ${tone.dot}`}
                style={{ left: `${b * 100}%` }}
              />
            </div>
            <div className="relative mt-2 h-4 font-mono text-[11px] text-ink-3 tabular-nums">
              <span className="absolute left-0">0</span>
              <span className="absolute left-1/4 -translate-x-1/2">0.25</span>
              <span className="absolute right-0">1</span>
            </div>
          </div>
          <ul className="mt-3 grid grid-cols-3 gap-3 border-t border-line pt-3 text-xs leading-snug text-ink-2">
            {BRIER_KEY.map((k) => (
              <li key={k.at}>
                <span className="block font-mono text-sm text-ink tabular-nums">{k.at}</span>
                {k.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
