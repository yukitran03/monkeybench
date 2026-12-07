import {
  buildBatch,
  callLeaf,
  canonicalJson as coreCanonical,
  merkleRoot as coreMerkle,
  sha256Hex as coreSha,
  type CallRow,
} from "@monkeybench/core";
import { ADMIN, entrantPda, periodPda, type SealAccount } from "@monkeybench/chain";
import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  checkBatch,
  defaultHour,
  leafOfCall,
  memoFromTransaction,
  merkleRoot,
  sha256Hex,
  verifyHour,
  type ChainReader,
  type HourJson,
} from "../src/lib/verify";

const T = 1_796_623_200;
const calls: CallRow[] = [
  { variant: "flow+mem", analyst: "flow", memory: true, token: "tokA", p: 0.31, reason: "buyers" },
  { variant: "flow-mem", analyst: "flow", memory: false, token: "tokA", p: 0.22, reason: "flat" },
  { variant: "flow+mem", analyst: "flow", memory: true, token: "tokB", p: 0.6, reason: "spike" },
];
const built = buildBatch({
  t: T,
  universe: [
    { token: "tokA", symbol: "A", pool: "pA", reserveUsd: 1e5, c: 0.009, rank: 1 },
    { token: "tokB", symbol: "B", pool: "pB", reserveUsd: 1e5, c: 0.009, rank: 2 },
  ],
  snapshotRoot: "ab".repeat(32),
  calls,
  lessonSetHashes: { flow: "cd".repeat(32) },
  configHash: "ef".repeat(32),
  periodId: 1,
});
const memo = `mb1:batch:${T}:${built.hash}`;
const plain = calls.map(({ variant, token, p, reason }) => ({ variant, token, p, reason }));

describe("browser hashing matches the worker", () => {
  it("canonical JSON, sha256, call leaves and Merkle roots agree with @monkeybench/core", async () => {
    const value = { b: [1, { d: "x", c: 2.5 }], a: null };
    expect(canonicalJson(value)).toBe(coreCanonical(value));
    expect(await sha256Hex("abc")).toBe(coreSha("abc"));
    expect(await leafOfCall(plain[0]!)).toBe(callLeaf(calls[0]!));
    const leaves = ["a", "b", "c", "d", "e"].map((x) => coreSha(x));
    expect(await merkleRoot(leaves)).toBe(coreMerkle(leaves));
  });
});

describe("checkBatch", () => {
  it("passes every check for an untouched hour", async () => {
    const checks = await checkBatch({
      t: T,
      batchJson: built.json,
      memoText: memo,
      calls: plain,
      sealedAt: T - 600,
    });
    expect(checks.every((c) => c.ok)).toBe(true);
    expect(checks.map((c) => c.id)).toEqual(["memo", "record", "time", "count", "calls"]);
  });

  it("catches a probability changed after sealing", async () => {
    const tampered = plain.map((c, i) => (i === 0 ? { ...c, p: 0.32 } : c));
    const checks = await checkBatch({
      t: T,
      batchJson: built.json,
      memoText: memo,
      calls: tampered,
      sealedAt: T - 600,
    });
    expect(checks.find((c) => c.id === "calls")?.ok).toBe(false);
    expect(checks.find((c) => c.id === "record")?.ok).toBe(true);
  });

  it("fails the record check when the memo names another hash, and the time check when sealed late", async () => {
    const checks = await checkBatch({
      t: T,
      batchJson: built.json,
      memoText: `mb1:batch:${T}:${"0".repeat(64)}`,
      calls: plain,
      sealedAt: T + 5,
    });
    expect(checks.find((c) => c.id === "record")?.ok).toBe(false);
    expect(checks.find((c) => c.id === "time")?.ok).toBe(false);
  });

  it("skips the call checks while the hour is still sealed", async () => {
    const checks = await checkBatch({
      t: T,
      batchJson: built.json,
      memoText: memo,
      calls: null,
      sealedAt: T - 600,
    });
    expect(checks.map((c) => c.id)).toEqual(["memo", "record", "time"]);
  });
});

describe("memoFromTransaction", () => {
  it("reads the memo text and block time from a jsonParsed getTransaction result", () => {
    const tx = {
      result: {
        blockTime: T - 600,
        transaction: {
          message: {
            instructions: [
              { program: "system", parsed: { type: "transfer" } },
              {
                program: "spl-memo",
                programId: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
                parsed: memo,
              },
            ],
          },
        },
      },
    };
    expect(memoFromTransaction(tx)).toEqual({ memo, blockTime: T - 600 });
  });

  it("returns null when the transaction has no memo or does not exist", () => {
    expect(memoFromTransaction({ result: null })).toBeNull();
    expect(
      memoFromTransaction({
        result: { blockTime: 1, transaction: { message: { instructions: [] } } },
      }),
    ).toBeNull();
  });
});

describe("verifyHour", () => {
  const CONFIG = "ef".repeat(32);
  const period = { configHash: CONFIG, startT: T - 7200 };
  const revealed: HourJson = {
    batchJson: built.json,
    memoSig: "sig",
    revealed: true,
    calls: plain,
    period,
  };
  const sealed: HourJson = { ...revealed, revealed: false, calls: [] };
  const found = async () => ({ memo, blockTime: T - 600 });
  const OPENED_SLOT = 1_000n;

  /** A chain where the house sealed this hour's record under `period`. */
  async function chain(over: Partial<ChainReader> = {}, seal: Partial<SealAccount> = {}) {
    const base: ChainReader = {
      readSeal: async () => ({
        entrant: await entrantPda(ADMIN),
        period: await periodPda(CONFIG, T - 7200),
        t: T,
        commitment: built.hash,
        sealedAt: T - 300,
        slot: 1_200n,
        ...seal,
      }),
      readPeriod: async () => ({
        configHash: CONFIG,
        preregHash: "00".repeat(32),
        startT: T - 7200,
        official: true,
        openedAt: T - 9000,
        openedSlot: OPENED_SLOT,
      }),
      readProgramData: async () => ({ slot: 900n, authority: ADMIN }),
      readMemo: found,
    };
    return { ...base, ...over };
  }
  const memoHour: HourJson = { ...revealed, period: { configHash: CONFIG, startT: null } };
  const memoSealed: HourJson = { ...memoHour, revealed: false, calls: [] };
  const memoOnly = (over: Partial<ChainReader> = {}) =>
    chain({ readSeal: async () => null, ...over });
  const ids = (out: Awaited<ReturnType<typeof verifyHour>>) =>
    out.state === "done" ? out.checks.map((c) => `${c.id}:${c.ok}`) : out.state;

  it("program-sealed hour passes seal, record, time, period, rules, count and calls", async () => {
    const out = await verifyHour(T, revealed, await chain(), false);
    expect(out).toMatchObject({ state: "done", mode: "program" });
    expect(ids(out)).toEqual([
      "seal:true",
      "record:true",
      "time:true",
      "period:true",
      "rules:true",
      "count:true",
      "calls:true",
    ]);
  });

  it("seal under another period fails the period check", async () => {
    const other = await periodPda("aa".repeat(32), T - 7200);
    const out = await verifyHour(T, revealed, await chain({}, { period: other }), false);
    expect(ids(out)).toContain("period:false");
  });

  it("program redeployed after the period opened fails the rules check", async () => {
    const redeployed = await chain({
      readProgramData: async () => ({ slot: 1_500n, authority: ADMIN }),
    });
    expect(ids(await verifyHour(T, revealed, redeployed, false))).toContain("rules:false");
  });

  it("frozen program passes the rules check only if it was not redeployed after the period opened", async () => {
    const rulesOf = async (slot: bigint) => {
      const reader = await chain({ readProgramData: async () => ({ slot, authority: null }) });
      const out = await verifyHour(T, revealed, reader, false);
      return out.state === "done" ? out.checks.find((c) => c.id === "rules") : undefined;
    };
    const clean = await rulesOf(900n);
    expect(clean?.ok).toBe(true);
    expect(clean?.detail).toMatch(/frozen/i);
    expect((await rulesOf(5_000n))?.ok).toBe(false);
  });

  it("an hour whose period is on chain but that has no house seal fails the seal check", async () => {
    const out = await verifyHour(T, revealed, await chain({ readSeal: async () => null }), false);
    expect(out).toMatchObject({ state: "done", mode: "program" });
    expect(ids(out)).toEqual(["seal:false"]);
  });

  it("memo-only hour verifies through the memo path and says so", async () => {
    const out = await verifyHour(T, memoHour, await memoOnly(), false);
    expect(out).toMatchObject({ state: "done", mode: "memo" });
    expect(ids(out)).toEqual(["memo:true", "record:true", "time:true", "count:true", "calls:true"]);
  });

  it("tamper is caught in both modes", async () => {
    expect(await verifyHour(T, revealed, await chain(), true)).toMatchObject({ tampered: "calls" });
    expect(ids(await verifyHour(T, revealed, await chain(), true))).toContain("calls:false");
    expect(ids(await verifyHour(T, sealed, await chain(), true))).toContain("record:false");
    expect(ids(await verifyHour(T, memoHour, await memoOnly(), true))).toContain("calls:false");
    expect(ids(await verifyHour(T, memoSealed, await memoOnly(), true))).toContain("record:false");
  });

  it("says the memo was not found instead of failing the hash checks", async () => {
    expect(
      await verifyHour(T, memoHour, await memoOnly({ readMemo: async () => null }), false),
    ).toEqual({
      state: "memo-missing",
      memoSig: "sig",
    });
  });

  it("says Solana was unreachable when a chain read fails", async () => {
    const down = async () => {
      throw new Error("Solana RPC answered 503");
    };
    for (const [hour, reader] of [
      [revealed, await chain({ readSeal: down })],
      [revealed, await chain({ readProgramData: down })],
      [memoHour, await memoOnly({ readMemo: down })],
    ] as const)
      expect(await verifyHour(T, hour, reader, false)).toEqual({
        state: "unreachable",
        message: "Solana RPC answered 503",
      });
  });
});

describe("defaultHour", () => {
  it("starts on the newest settled hour, where every check can run", () => {
    const hours = [
      { t: 3, label: "c", status: "sealed" },
      { t: 2, label: "b", status: "settled" },
      { t: 1, label: "a", status: "settled" },
    ];
    expect(defaultHour(hours)).toBe(2);
    expect(defaultHour(hours.slice(0, 1))).toBe(3);
    expect(defaultHour([])).toBeNull();
  });
});
