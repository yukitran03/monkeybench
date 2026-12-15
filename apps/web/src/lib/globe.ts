/**
 * The monkey globe: a team's 1,000 monkeys as points on a sphere, ordered from the monkeys that
 * beat the team (the top cap) down to the ones the team beat. The boundary is the team's line, so
 * the share of the globe below it is the share of monkeys beaten. Pure maths, drawn by
 * components/monkey-globe.tsx.
 */

export const MONKEYS = 1000;

export type Tone = "lost" | "tied" | "beaten";

/** How many of the team's monkeys it beat, tied with, and lost to. */
export interface MonkeyCounts {
  beaten: number;
  tied: number;
  lost: number;
}

/**
 * Back from a leaderboard row: the program's share is (worse + tied / 2) / 1,000, and it stores
 * how many monkeys were worse. Null before the team's first scored call.
 */
export function monkeyCounts(row: {
  percentile: number | null;
  monkeysWorse: number;
}): MonkeyCounts | null {
  if (row.percentile === null) return null;
  const beaten = Math.min(MONKEYS, Math.max(0, Math.round(row.monkeysWorse)));
  const tiedRaw = Math.round(2 * (row.percentile * MONKEYS - beaten));
  const tied = Math.min(MONKEYS - beaten, Math.max(0, tiedRaw));
  return { beaten, tied, lost: MONKEYS - beaten - tied };
}

/**
 * Monkeys beaten with ties counted half, as the program counts them: 852, or 989.5. Never rounded,
 * so a team at 989.5 does not read as the 990 that Skilled needs.
 */
export function beatenText(n: number): string {
  return Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(1);
}

/** The counts part of the way through the opening animation: the team climbs past its monkeys. */
export function grownCounts(c: MonkeyCounts, k: number): MonkeyCounts {
  const f = Math.min(1, Math.max(0, k));
  const beaten = Math.round(c.beaten * f);
  const tied = Math.round(c.tied * f);
  return { beaten, tied, lost: MONKEYS - beaten - tied };
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * `n` points spread evenly over the unit sphere (a Fibonacci lattice), from the top (y near 1)
 * down. Heights are evenly spaced, so the first k points cover a cap of k / n of the area.
 * Returned as x, y, z triples.
 */
export function sphere(n: number): Float32Array {
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * GOLDEN_ANGLE;
    out[3 * i] = Math.cos(a) * r;
    out[3 * i + 1] = y;
    out[3 * i + 2] = Math.sin(a) * r;
  }
  return out;
}

/** The i-th point from the top: the monkeys that beat the team first, then the tied, then the beaten. */
export function toneAt(i: number, c: MonkeyCounts): Tone {
  if (i < c.lost) return "lost";
  if (i < c.lost + c.tied) return "tied";
  return "beaten";
}

/** Height of the team's line: 1 when it beats every monkey, −1 when every monkey beats it. */
export function lineY(c: MonkeyCounts, n = MONKEYS): number {
  return 1 - (2 * (c.lost + c.tied / 2)) / n;
}

/**
 * A point turned by `yaw` about the vertical axis, then by `pitch` about the horizontal one.
 * The viewer looks down −z, so z > 0 faces them; a negative pitch leans the top towards them.
 */
export function turn(
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
): [number, number, number] {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return [x1, y * cp + z1 * sp, -y * sp + z1 * cp];
}

/** Which part of the team's ring faces the viewer, as angles round the ring (radians). */
export interface RingArcs {
  y: number;
  /** The ring's radius on the unit globe. */
  rr: number;
  /** From one edge of the globe to the other, through the point nearest the viewer. */
  front: [number, number] | null;
  /** The rest of the ring, starting where `front` ends. */
  back: [number, number] | null;
  /** The point nearest the viewer, where the agent's bead sits, if any of the ring faces them. */
  bead: number | null;
}

/**
 * The ring at height `y`, seen through {@link turn}. A ring point at angle a has depth
 * −y·sin(pitch) + rr·cos(pitch)·sin(a − yaw), so it is nearest the viewer at a = yaw + π/2 and
 * faces them while sin(a − yaw) ≥ y·tan(pitch)/rr.
 */
export function ringArcs(y: number, yaw: number, pitch: number): RingArcs | null {
  if (Math.abs(y) >= 0.999) return null;
  const rr = Math.sqrt(1 - y * y);
  const nearest = yaw + Math.PI / 2;
  const k = (y * Math.sin(pitch)) / (rr * Math.cos(pitch));
  const whole: [number, number] = [nearest - Math.PI, nearest + Math.PI];
  if (k >= 1) return { y, rr, front: null, back: whole, bead: null };
  if (k <= -1) return { y, rr, front: whole, back: null, bead: nearest };
  const t = Math.asin(k);
  return {
    y,
    rr,
    front: [yaw + t, yaw + Math.PI - t],
    back: [yaw + Math.PI - t, yaw + 2 * Math.PI + t],
    bead: nearest,
  };
}
