import { createHash } from "node:crypto";
import { brier, costThreshold, monkeySeed, permute } from "@monkeybench/core";
import { getAddressDecoder, getAddressEncoder, type Address } from "@solana/kit";

/**
 * A made-up hour for the method page's figures, scored with the real functions. The team gives
 * its highest probabilities to the two tokens that went up, so no shuffle can do better than it.
 */
export const DEMO = {
  tokens: [
    { symbol: "KOI", p: 0.64, y: 1 as const },
    { symbol: "ZAP", p: 0.22, y: 0 as const },
    { symbol: "MOCHI", p: 0.72, y: 1 as const },
    { symbol: "FERN", p: 0.12, y: 0 as const },
    { symbol: "GLOW", p: 0.31, y: 0 as const },
  ],
};

const SEED = "6d6f6e6b65792d64656d6f2d73656564"; // "monkey-demo-seed"

/** The team's Brier for the hour: Σ (p − y)². */
export function teamTotal(): number {
  return DEMO.tokens.reduce((s, t) => s + brier(t.p, t.y), 0);
}

/** One monkey's shuffle of the team's own probabilities over the hour's tokens. */
export function monkeyShuffle(m: number): number[] {
  return permute(
    DEMO.tokens.map((t) => t.p),
    monkeySeed("monkeybench-method-demo", m),
  );
}

/** Each monkey's Brier for the hour. */
export function monkeyTotals(n: number): number[] {
  return Array.from({ length: n }, (_, m) =>
    monkeyShuffle(m).reduce((s, p, i) => s + brier(p, DEMO.tokens[i]!.y), 0),
  );
}

/** Monkeys with a worse total than the team, ties counted half. */
export function beatenBy(team: number, monkeys: readonly number[]): number {
  return monkeys.reduce(
    (n, m) => n + (m > team + 1e-12 ? 1 : Math.abs(m - team) <= 1e-12 ? 0.5 : 0),
    0,
  );
}

/** The cost a call must beat, as pre-registered. */
export const demoCost = (reserveUsd: number) => costThreshold(reserveUsd);

/** The order the grid lights its monkeys in: a fixed shuffle of 0…n−1. */
export function gridOrder(n: number): number[] {
  return permute(
    Array.from({ length: n }, (_, i) => i),
    SEED,
  );
}

export type SealPartKey = "tag" | "t" | "entrant" | "n" | "calls" | "salt";
export type SealPart = { key: SealPartKey; size: number; hex: string };

const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest();
const hexOf = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");

/** A seal piece by piece: the bytes of sha256("mb1:entry:v1" ‖ t ‖ entrant ‖ n ‖ calls ‖ salt). */
export function sealView(input: { t: number; entrant: string; ps: number[]; saltHex: string }): {
  t: number;
  entrant: string;
  ps: number[];
  parts: SealPart[];
  commitment: string;
} {
  const { t, entrant, ps } = input;
  const tBytes = Buffer.alloc(8);
  tBytes.writeBigInt64LE(BigInt(t));
  const calls = Buffer.alloc(2 * ps.length);
  ps.forEach((p, i) => calls.writeUInt16LE(p, 2 * i));
  const bytes: [SealPartKey, Uint8Array][] = [
    ["tag", new TextEncoder().encode("mb1:entry:v1")],
    ["t", tBytes],
    ["entrant", Uint8Array.from(getAddressEncoder().encode(entrant as Address))],
    ["n", Uint8Array.of(ps.length)],
    ["calls", calls],
    ["salt", Buffer.from(input.saltHex, "hex")],
  ];
  return {
    t,
    entrant,
    ps,
    parts: bytes.map(([key, b]) => ({ key, size: b.length, hex: hexOf(b) })),
    commitment: hexOf(sha256(Buffer.concat(bytes.map(([, b]) => b)))),
  };
}

/**
 * The demo team's seal for the demo hour. The wallet and the salt are made up from fixed
 * strings, so the figure never changes.
 */
export function demoSeal(): ReturnType<typeof sealView> {
  return sealView({
    t: 1_796_713_200, // 2026-12-08 07:00 UTC
    entrant: getAddressDecoder().decode(sha256("monkeybench-method-demo:wallet")),
    ps: DEMO.tokens.map((tok) => Math.round(tok.p * 10_000)),
    saltHex: hexOf(sha256("monkeybench-method-demo:salt")),
  });
}
