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
  /** Diameter in px. */
  size: number;
  /** Seconds to fall the height of the screen. */
  fall: number;
  /** A negative delay: the flake starts part-way down. */
  wait: number;
  /** How far it drifts sideways, in px. */
  sway: number;
  opacity: number;
};

/** The same snow on every render (a seeded generator), so server and browser agree. */
export function flakes(n: number, seed = 1225): Flake[] {
  let s = seed >>> 0;
  const rand = () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return Array.from({ length: n }, () => {
    const size = r2(2 + rand() * 4);
    // Bigger flakes read as nearer, so they fall a little faster.
    const fall = r2(Math.min(18, Math.max(9, 17 - (size - 2) * 1.6 + rand() * 2)));
    return {
      x: r2(rand() * 99.9),
      y: r2(rand() * 99.9),
      size,
      fall,
      wait: -r2(rand() * fall * 0.99),
      sway: Math.round(10 + rand() * 30),
      opacity: r2(0.45 + rand() * 0.5),
    };
  });
}
