// Christmas mode: a third choice next to light and dark. It is the dark palette with the
// decorations switched on (a class on <html>), kept in the reader's browser like the theme.

export type Mode = "light" | "dark" | "christmas";

export const XMAS_KEY = "mb-xmas";
export const XMAS_CLASS = "xmas";

/** Runs before the page paints, so a reader who chose Christmas never sees it arrive late. */
export const XMAS_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(XMAS_KEY)})==="1")document.documentElement.classList.add(${JSON.stringify(XMAS_CLASS)})}catch(e){}`;

/** What a mode sets: the palette for the theme provider, and whether the decorations are up. */
export function settingsFor(mode: Mode): { theme: "light" | "dark"; xmas: boolean } {
  return mode === "light"
    ? { theme: "light", xmas: false }
    : { theme: "dark", xmas: mode === "christmas" };
}

/** The mode the page is in, from the resolved theme and the decorations. */
export function modeOf(theme: string | undefined, xmas: boolean): Mode {
  if (xmas) return "christmas";
  return theme === "dark" ? "dark" : "light";
}

export type Flake = {
  /** Across the screen, in %. */
  x: number;
  /** Where it rests when motion is reduced, in % of the screen's height. */
  y: number;
  /** Width of the crystal in px. */
  size: number;
  /** Which of the three crystals (a stellar dendrite, a sectored plate, a fern). */
  shape: 0 | 1 | 2;
  /** Seconds to fall the height of the screen. */
  fall: number;
  /** A negative delay: the flake starts part-way down. */
  wait: number;
  /** How far it drifts sideways, in px. */
  sway: number;
  /** Seconds for one slow turn, and which way it turns. */
  spin: number;
  turn: "normal" | "reverse";
  opacity: number;
};

/** mulberry32: the same numbers from the same seed, so server and browser agree. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** The same snow on every render (a seeded generator), so server and browser agree. */
export function flakes(n: number, seed = 1225): Flake[] {
  const rand = seeded(seed);
  return Array.from({ length: n }, () => {
    const size = r2(8 + rand() * 8);
    // Bigger flakes read as nearer, so they fall a little faster.
    const fall = r2(Math.min(18, Math.max(9, 17 - (size - 8) * 0.8 + rand() * 2)));
    return {
      x: r2(rand() * 99.9),
      y: r2(rand() * 99.9),
      size,
      shape: Math.floor(rand() * 3) as 0 | 1 | 2,
      fall,
      wait: -r2(rand() * fall * 0.99),
      sway: Math.round(10 + rand() * 30),
      spin: r2(8 + rand() * 12),
      turn: rand() < 0.5 ? "normal" : "reverse",
      opacity: r2(0.55 + rand() * 0.4),
    };
  });
}

/** Bulb colours: berry red, banana gold, jungle green and a warm white. */
export const BULB_COLORS = ["#E0464B", "#F5CF5A", "#2FD07F", "#FFF1CF"] as const;
/** One lap of the chase, and how far behind its left neighbour each bulb lights. */
export const CHASE_SECONDS = 6.72;
const CHASE_STEP = 0.28;

/** Swag widths, hook heights and sags: uneven, like a string hung by hand. */
const SWAG_WIDTHS = [148, 126, 170, 138, 158, 132, 176];
const HOOK_Y = [2, 3.2, 1.6, 2.6, 1.8, 3, 2.2];
const SAG = [15, 12, 17, 13, 16, 12.5, 18];
/** Where each bulb clips onto its swag, as a fraction of the curve. */
const ON_SWAG = [0.24, 0.5, 0.76];

export type Bulb = {
  x: number;
  y: number;
  /** Degrees, following the slope of the cable where it hangs. */
  tilt: number;
  color: (typeof BULB_COLORS)[number];
  /** A negative delay, so the light runs left to right along the string. */
  wait: number;
};

export type LightString = {
  /** The cable, as one SVG path of quadratic swags. */
  cable: string;
  hooks: { x: number; y: number }[];
  bulbs: Bulb[];
};

/**
 * A string of lights draped from hooks across `width` px: uneven swags, three bulbs clipped
 * to each, every bulb tilted with the cable. Fixed numbers, so server and browser agree.
 */
export function lightString(width: number): LightString {
  const swags: { x0: number; ya: number; cx: number; cy: number; x1: number; yb: number }[] = [];
  let x = -40;
  for (let i = 0; x < width; i++) {
    const k = i % SWAG_WIDTHS.length;
    const w = SWAG_WIDTHS[k] ?? 150;
    const ya = HOOK_Y[k] ?? 2;
    const yb = HOOK_Y[(k + 1) % HOOK_Y.length] ?? 2;
    // The control point that puts the middle of the curve `sag` px under the lower hook.
    const cy = (4 * (Math.max(ya, yb) + (SAG[k] ?? 15)) - ya - yb) / 2;
    swags.push({ x0: x, ya, cx: x + w / 2, cy, x1: x + w, yb });
    x += w;
  }
  const points = swags.flatMap((s) =>
    ON_SWAG.map((t) => {
      const u = 1 - t;
      const dx = 2 * u * (s.cx - s.x0) + 2 * t * (s.x1 - s.cx);
      const dy = 2 * u * (s.cy - s.ya) + 2 * t * (s.yb - s.cy);
      return {
        x: r1(u * u * s.x0 + 2 * u * t * s.cx + t * t * s.x1),
        y: r1(u * u * s.ya + 2 * u * t * s.cy + t * t * s.yb),
        tilt: r1(((Math.atan2(dy, dx) * 180) / Math.PI) * 0.8),
      };
    }),
  );
  const bulbs = points.map((p, n) => ({
    ...p,
    color: BULB_COLORS[n % BULB_COLORS.length] ?? BULB_COLORS[0],
    wait: -r2(((points.length - n) * CHASE_STEP) % CHASE_SECONDS),
  }));
  return {
    cable: swags
      .map((s) => `M${r1(s.x0)} ${s.ya}Q${r1(s.cx)} ${r1(s.cy)} ${r1(s.x1)} ${s.yb}`)
      .join(""),
    hooks: swags.map((s) => ({ x: r1(s.x0), y: s.ya })),
    bulbs,
  };
}
