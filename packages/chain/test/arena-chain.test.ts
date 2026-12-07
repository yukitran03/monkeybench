import { readFileSync } from "node:fs";
import { AccountRole, address, createNoopSigner, getAddressEncoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  ADMIN,
  COMPUTE_BUDGET_PROGRAM,
  computeUnitLimitIx,
  decodeEntry,
  decodeOutcomes,
  decodeRound,
  decodeScorecard,
  entryPda,
  forfeitIx,
  openRoundIx,
  openScorecardIx,
  outcomesPda,
  postOutcomesIx,
  revealIx,
  roundPda,
  scorecardPda,
} from "../src";

interface IdlAccount {
  name: string;
  writable?: boolean;
  signer?: boolean;
}
const idl = JSON.parse(
  readFileSync(new URL("../../../programs/idl/monkeybench.json", import.meta.url), "utf8"),
) as {
  instructions: { name: string; discriminator: number[]; accounts: IdlAccount[] }[];
  accounts: { name: string; discriminator: number[] }[];
};
const ixDisc = (name: string) => idl.instructions.find((i) => i.name === name)!.discriminator;
const accDisc = (name: string) => idl.accounts.find((a) => a.name === name)!.discriminator;
const idlAccounts = (name: string) => idl.instructions.find((i) => i.name === name)!.accounts;

const T = 1_796_623_200;
const A = "ab".repeat(32);
const C = "cd".repeat(32);
const le = (bytesOf: (v: DataView) => void, n: number) => {
  const b = new Uint8Array(n);
  bytesOf(new DataView(b.buffer));
  return [...b];
};
const i64 = (n: number) => le((v) => v.setBigInt64(0, BigInt(n), true), 8);
const u64 = (n: bigint) => le((v) => v.setBigUint64(0, n, true), 8);
const u32 = (n: number) => le((v) => v.setUint32(0, n, true), 4);
const u16 = (n: number) => le((v) => v.setUint16(0, n, true), 2);
const f64s = (xs: number[]) => xs.flatMap((x) => le((v) => v.setFloat64(0, x, true), 8));
const bytes = (hex: string) => hex.match(/../g)!.map((x) => parseInt(x, 16));
const key = (a: string) => [...getAddressEncoder().encode(address(a))];

const admin = createNoopSigner(ADMIN);
const payer = createNoopSigner(address("7ehvtHB88HLcSxdx1Afqxh32iGjqTecsJnfC16MY6WQW"));
const tokenA = address("So11111111111111111111111111111111111111112");
const tokenB = address("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const someKey = address("3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La");

/** Account roles and names must be the IDL's, in the IDL's order. */
function expectAccounts(ix: { accounts?: readonly { role: AccountRole }[] }, name: string) {
  const want = idlAccounts(name).map((a) =>
    a.signer
      ? a.writable
        ? AccountRole.WRITABLE_SIGNER
        : AccountRole.READONLY_SIGNER
      : a.writable
        ? AccountRole.WRITABLE
        : AccountRole.READONLY,
  );
  expect(ix.accounts?.map((a) => a.role)).toEqual(want);
}

describe("arena instructions", () => {
  it("open_round encodes t, tokens, pools, costs and the universe hash", async () => {
    const ix = await openRoundIx({
      admin,
      t: T,
      tokens: [tokenA, tokenB],
      pools: [tokenB, tokenA],
      cost: [0.005, 0.0125],
      universeHashHex: A,
    });
    expect([...ix.data!]).toEqual([
      ...ixDisc("open_round"),
      ...i64(T),
      ...u32(2),
      ...key(tokenA),
      ...key(tokenB),
      ...u32(2),
      ...key(tokenB),
      ...key(tokenA),
      ...u32(2),
      ...f64s([0.005, 0.0125]),
      ...bytes(A),
    ]);
    expectAccounts(ix, "open_round");
    expect(ix.accounts![0]!.address).toBe(await roundPda(T));
  });

  it("post_outcomes encodes prices, the void mask and the candles hash", async () => {
    const ix = await postOutcomesIx({
      admin,
      t: T,
      entry: [1, 0],
      exit: [1.02, 0],
      voidMask: 0b10,
      candlesHashHex: C,
    });
    expect([...ix.data!]).toEqual([
      ...ixDisc("post_outcomes"),
      ...i64(T),
      ...u32(2),
      ...f64s([1, 0]),
      ...u32(2),
      ...f64s([1.02, 0]),
      ...u16(0b10),
      ...bytes(C),
    ]);
    expectAccounts(ix, "post_outcomes");
    expect(ix.accounts!.slice(0, 2).map((a) => a.address)).toEqual([
      await outcomesPda(T),
      await roundPda(T),
    ]);
  });

  it("open_scorecard names the scorecard of a period and an entrant", async () => {
    const ix = await openScorecardIx({ payer, period: someKey, entrant: tokenA });
    expect([...ix.data!]).toEqual(ixDisc("open_scorecard"));
    expectAccounts(ix, "open_scorecard");
    expect(ix.accounts!.slice(0, 3).map((a) => a.address)).toEqual([
      await scorecardPda(someKey, tokenA),
      someKey,
      tokenA,
    ]);
  });

  it("reveal encodes the calls and the salt, for the seal's entry, outcomes and scorecard", async () => {
    const ix = await revealIx({
      payer,
      seal: tokenB,
      entrant: tokenA,
      period: someKey,
      t: T,
      ps: [7000, 3000],
      saltHex: A,
    });
    expect([...ix.data!]).toEqual([
      ...ixDisc("reveal"),
      ...u32(2),
      ...u16(7000),
      ...u16(3000),
      ...bytes(A),
    ]);
    expectAccounts(ix, "reveal");
    expect(ix.accounts!.slice(0, 5).map((a) => a.address)).toEqual([
      await entryPda(tokenB),
      tokenB,
      tokenA,
      await outcomesPda(T),
      await scorecardPda(someKey, tokenA),
    ]);
  });

  it("forfeit uses the same accounts as reveal and no arguments", async () => {
    const ix = await forfeitIx({ payer, seal: tokenB, entrant: tokenA, period: someKey, t: T });
    expect([...ix.data!]).toEqual(ixDisc("forfeit"));
    expectAccounts(ix, "forfeit");
  });

  it("computeUnitLimitIx asks the compute budget program for more units", () => {
    const ix = computeUnitLimitIx(1_400_000);
    expect(ix.programAddress).toBe(COMPUTE_BUDGET_PROGRAM);
    expect([...ix.data!]).toEqual([2, ...u32(1_400_000)]);
  });
});

describe("arena decoders", () => {
  const pad = (xs: number[], n: number, size: number) => [
    ...xs,
    ...Array(size * (n - xs.length / size)).fill(0),
  ];

  it("read a round, cutting the arrays to n", () => {
    const data = [
      ...accDisc("Round"),
      ...i64(T),
      2,
      ...pad([...key(tokenA), ...key(tokenB)], 10, 32),
      ...pad([...key(tokenB), ...key(tokenA)], 10, 32),
      ...pad(f64s([0.005, 0.0125]), 10, 8),
      ...bytes(A),
      ...i64(T - 900),
      254,
    ];
    expect(data.length).toBe(778);
    expect(decodeRound(new Uint8Array(data))).toEqual({
      t: T,
      n: 2,
      tokens: [tokenA, tokenB],
      pools: [tokenB, tokenA],
      cost: [0.005, 0.0125],
      universeHash: A,
      openedAt: T - 900,
    });
  });

  it("read outcomes", () => {
    const data = [
      ...accDisc("Outcomes"),
      ...i64(T),
      2,
      ...pad(f64s([1, 0]), 10, 8),
      ...pad(f64s([1.02, 0]), 10, 8),
      ...u16(0b10),
      ...u16(0b01),
      ...bytes(C),
      ...i64(T + 3660),
      253,
    ];
    expect(data.length).toBe(222);
    expect(decodeOutcomes(new Uint8Array(data))).toEqual({
      t: T,
      n: 2,
      entry: [1, 0],
      exit: [1.02, 0],
      voidMask: 0b10,
      upMask: 0b01,
      candlesHash: C,
      postedAt: T + 3660,
    });
  });

  it("read an entry", () => {
    const data = [
      ...accDisc("Entry"),
      ...key(tokenB),
      ...key(tokenA),
      ...key(someKey),
      ...i64(T),
      2,
      ...pad([...u16(7000), ...u16(3000)], 10, 2),
      0,
      1,
      ...u32(9_000_000),
      ...u16(740),
      ...u16(260),
      ...i64(T + 3700),
      252,
    ];
    expect(data.length).toBe(152);
    expect(decodeEntry(new Uint8Array(data))).toEqual({
      seal: tokenB,
      entrant: tokenA,
      period: someKey,
      t: T,
      n: 2,
      ps: [7000, 3000],
      forfeited: false,
      scored: 1,
      brierHour: 9_000_000,
      monkeysWorseHour: 740,
      monkeysTiedHour: 260,
      at: T + 3700,
    });
  });

  it("read a scorecard: totals from offset 8, brier_sum at 8008", () => {
    const totals = Array.from({ length: 1000 }, (_, m) => BigInt(m) * 10n);
    const data = [
      ...accDisc("Scorecard"),
      ...totals.flatMap(u64),
      ...u64(362_010_000n),
      ...i64(T),
      ...i64(T + 3600),
      ...key(tokenA),
      ...key(someKey),
      ...u32(2),
      ...u32(13),
      ...u32(1),
      ...u32(4),
      ...u16(664),
      ...u16(8),
      251,
      0,
      0,
      0,
    ];
    expect(data.length).toBe(8120);
    expect(decodeScorecard(new Uint8Array(data))).toEqual({
      entrant: tokenA,
      period: someKey,
      monkeyTotals: totals,
      brierSum: 362_010_000n,
      firstT: T,
      lastT: T + 3600,
      hours: 2,
      calls: 13,
      missedHours: 1,
      missedCalls: 4,
      monkeysWorse: 664,
      monkeysTied: 8,
    });
  });

  it("return null for another account type", () => {
    expect(decodeEntry(new Uint8Array(152))).toBeNull();
    expect(decodeScorecard(new Uint8Array(100))).toBeNull();
  });
});
