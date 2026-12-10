import { createHash } from "node:crypto";
import { getAddressEncoder, type Address } from "@solana/kit";
import { concat, i64, toHex } from "./bytes";

// The arena's scoring, exactly as the program computes it in programs/monkeybench/src/arena.rs.
// Both sides are pinned by test/arena-vector.json.

export const MONKEYS = 1000;
export const P_MAX = 10_000;
export const MAX_TOKENS = 10;
/** Brier of one call in the program's units: (P − Y)² with P, Y in basis points, so 1.0 = 1e8. */
const UNIT = 100_000_000;

const enc = new TextEncoder();
const sha256 = (bytes: Uint8Array) => toHex(createHash("sha256").update(bytes).digest());

function u16s(xs: readonly number[]): Uint8Array {
  const out = new Uint8Array(2 * xs.length);
  const view = new DataView(out.buffer);
  xs.forEach((x, i) => view.setUint16(2 * i, x, true));
  return out;
}

function f64s(xs: readonly number[]): Uint8Array {
  const out = new Uint8Array(8 * xs.length);
  const view = new DataView(out.buffer);
  xs.forEach((x, i) => view.setFloat64(8 * i, x, true));
  return out;
}

function checkCount(n: number): void {
  if (!Number.isInteger(n) || n < 1 || n > MAX_TOKENS) throw new Error(`arena: ${n} tokens`);
}

function checkPs(ps: readonly number[]): void {
  checkCount(ps.length);
  for (const p of ps)
    if (!Number.isInteger(p) || p < 0 || p > P_MAX) throw new Error(`arena: bad probability ${p}`);
}

/**
 * The commitment a team seals for an hour:
 * sha256("mb1:entry:v1" ‖ t (i64 LE) ‖ entrant ‖ n (u8) ‖ ps (u16 LE each) ‖ salt (32 bytes)).
 */
export function entryCommitment(input: {
  t: number;
  entrant: Address;
  ps: readonly number[];
  saltHex: string;
}): string {
  checkPs(input.ps);
  if (!/^[0-9a-f]{64}$/i.test(input.saltHex)) throw new Error("arena: salt must be 32 bytes");
  return sha256(
    concat(
      enc.encode("mb1:entry:v1"),
      i64(input.t),
      getAddressEncoder().encode(input.entrant),
      [input.ps.length],
      u16s(input.ps),
      Uint8Array.from(input.saltHex.match(/../g)!, (x) => parseInt(x, 16)),
    ),
  );
}

/**
 * Which tokens went up: bit i is set when exit/entry − 1 > cost (the rule of settleCall). A void
 * token carries prices 0 and 0; a live one carries finite prices above 0.
 * @throws on prices that break those rules or a void bit past the last token.
 */
export function upMask(input: {
  entry: readonly number[];
  exit: readonly number[];
  cost: readonly number[];
  voidMask: number;
}): number {
  const n = input.entry.length;
  checkCount(n);
  if (input.exit.length !== n || input.cost.length !== n) throw new Error("arena: lengths differ");
  if (input.voidMask >> n !== 0) throw new Error("arena: void bit past the last token");
  let mask = 0;
  for (let i = 0; i < n; i++) {
    const entry = input.entry[i]!;
    const exit = input.exit[i]!;
    if (((input.voidMask >> i) & 1) === 1) {
      // Exactly +0: -0 hashes differently and would let the poster pick between seeds.
      if (!Object.is(entry, 0) || !Object.is(exit, 0))
        throw new Error(`arena: void token ${i} has a price`);
      continue;
    }
    if (!(Number.isFinite(entry) && entry > 0 && Number.isFinite(exit) && exit > 0))
      throw new Error(`arena: bad price for token ${i}`);
    if (exit / entry - 1 > input.cost[i]!) mask |= 1 << i;
  }
  return mask;
}

/**
 * The monkeys' seed for an hour, from the posted CoinGecko prices:
 * sha256("mb1:monkeys:v1" ‖ t (i64 LE) ‖ n (u8) ‖ entry (f64 LE each) ‖ exit ‖ voidMask (u16 LE)).
 */
export function monkeySeed(input: {
  t: number;
  entry: readonly number[];
  exit: readonly number[];
  voidMask: number;
}): string {
  checkCount(input.entry.length);
  return sha256(
    concat(
      enc.encode("mb1:monkeys:v1"),
      i64(input.t),
      [input.entry.length],
      f64s(input.entry),
      f64s(input.exit),
      u16s([input.voidMask]),
    ),
  );
}

/** sfc32 as in core's seededRandom, returning the raw u32. a–d are the seed's first 16 bytes, big-endian. */
function sfc32(seedHex: string): () => number {
  let a = parseInt(seedHex.slice(0, 8), 16) >>> 0;
  let b = parseInt(seedHex.slice(8, 16), 16) >>> 0;
  let c = parseInt(seedHex.slice(16, 24), 16) >>> 0;
  let d = parseInt(seedHex.slice(24, 32), 16) >>> 0;
  return () => {
    const t = (((a + b) >>> 0) + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = ((c << 21) | (c >>> 11)) >>> 0;
    c = (c + t) >>> 0;
    return t;
  };
}

/** One revealed hour: tokens scored, the team's Brier sum, and each monkey's Brier sum. */
export interface HourScore {
  scored: number;
  brier: bigint;
  monkeyHour: bigint[];
}

/**
 * Scores an hour. Void tokens drop out. Monkey m = 0…999, in turn on one PRNG stream, shuffles the
 * team's own probabilities over the scored tokens (Fisher–Yates, i from n'−1 down to 1,
 * j = ⌊r·(i+1)/2³²⌋), so it keeps the team's confidence but not its information.
 */
export function scoreHour(input: {
  ps: readonly number[];
  upMask: number;
  voidMask: number;
  seedHex: string;
}): HourScore {
  checkPs(input.ps);
  const P: number[] = [];
  const Y: number[] = [];
  input.ps.forEach((p, i) => {
    if (((input.voidMask >> i) & 1) === 1) return;
    P.push(p);
    Y.push(((input.upMask >> i) & 1) === 1 ? P_MAX : 0);
  });
  const sum = (xs: readonly number[]) => xs.reduce((s, p, k) => s + (p - Y[k]!) ** 2, 0);
  const monkeyHour: bigint[] = [];
  for (const perm of shuffles(P, input.seedHex, MONKEYS)) monkeyHour.push(BigInt(sum(perm)));
  return { scored: P.length, brier: BigInt(sum(P)), monkeyHour };
}

/** Monkeys 0…count−1 in turn, on one PRNG stream: each a Fisher–Yates shuffle of P. */
function* shuffles(P: readonly number[], seedHex: string, count: number): Generator<number[]> {
  const next = sfc32(seedHex);
  const perm = new Array<number>(P.length);
  for (let m = 0; m < count; m++) {
    for (let k = 0; k < P.length; k++) perm[k] = P[k]!;
    for (let i = P.length - 1; i > 0; i--) {
      const j = Math.floor((next() * (i + 1)) / 2 ** 32);
      [perm[i], perm[j]] = [perm[j]!, perm[i]!];
    }
    yield perm;
  }
}

/**
 * The first `count` monkeys' shuffles of the team's scored calls (void tokens dropped), exactly
 * as the program deals them: for drawing what a monkey does with an hour.
 */
export function monkeyShuffles(
  input: { ps: readonly number[]; voidMask: number; seedHex: string },
  count: number,
): number[][] {
  checkPs(input.ps);
  const P = input.ps.filter((_, i) => ((input.voidMask >> i) & 1) === 0);
  // The generator reuses one array, so each shuffle is copied as it comes.
  const out: number[][] = [];
  for (const perm of shuffles(P, input.seedHex, Math.min(count, MONKEYS))) out.push([...perm]);
  return out;
}

/** A team's scorecard for one period, as the program keeps it. */
export interface Card {
  brierSum: bigint;
  calls: number;
  hours: number;
  missedHours: number;
  missedCalls: number;
  monkeyTotals: bigint[];
  monkeysWorse: number;
  monkeysTied: number;
  firstT: number;
  lastT: number;
}

export function emptyCard(): Card {
  return {
    brierSum: 0n,
    calls: 0,
    hours: 0,
    missedHours: 0,
    missedCalls: 0,
    monkeyTotals: Array<bigint>(MONKEYS).fill(0n),
    monkeysWorse: 0,
    monkeysTied: 0,
    firstT: 0,
    lastT: 0,
  };
}

/** Adds a revealed hour. An hour with nothing scored changes nothing. */
export function applyReveal(card: Card, t: number, hour: HourScore): Card {
  if (hour.scored === 0) return { ...card, monkeyTotals: [...card.monkeyTotals] };
  const brierSum = card.brierSum + hour.brier;
  const monkeyTotals = card.monkeyTotals.map((total, m) => total + hour.monkeyHour[m]!);
  return {
    ...card,
    brierSum,
    calls: card.calls + hour.scored,
    hours: card.hours + 1,
    monkeyTotals,
    monkeysWorse: monkeyTotals.filter((total) => total > brierSum).length,
    monkeysTied: monkeyTotals.filter((total) => total === brierSum).length,
    firstT: card.firstT === 0 ? t : Math.min(card.firstT, t),
    lastT: Math.max(card.lastT, t),
  };
}

/** Adds an hour sealed but never revealed: its scorable tokens count as Brier 1. */
export function applyForfeit(card: Card, scored: number): Card {
  return {
    ...card,
    monkeyTotals: [...card.monkeyTotals],
    missedHours: card.missedHours + (scored > 0 ? 1 : 0),
    missedCalls: card.missedCalls + scored,
  };
}

/**
 * The numbers people read: Brier with missed calls counted as 1, and the share of the 1,000
 * monkeys the team beats (ties count half). Null when there is nothing to show.
 */
export function cardView(card: Card): { brier: number | null; percentile: number | null } {
  const all = card.calls + card.missedCalls;
  return {
    brier: all === 0 ? null : (Number(card.brierSum) + card.missedCalls * UNIT) / all / UNIT,
    percentile: card.calls === 0 ? null : (card.monkeysWorse + card.monkeysTied / 2) / MONKEYS,
  };
}
