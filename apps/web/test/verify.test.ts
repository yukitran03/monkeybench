import {
  buildBatch,
  callLeaf,
  canonicalJson as coreCanonical,
  merkleRoot as coreMerkle,
  sha256Hex as coreSha,
  type CallRow,
} from "@monkeybench/core";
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
  const revealed: HourJson = {
    batchJson: built.json,
    memoSig: "sig",
    revealed: true,
    calls: plain,
  };
  const sealed: HourJson = { ...revealed, revealed: false, calls: [] };
  const found = async () => ({ memo, blockTime: T - 600 });

  it("passes an untouched hour", async () => {
    const out = await verifyHour(T, revealed, found, false);
    expect(out.state).toBe("done");
    expect(out.state === "done" && out.checks.every((c) => c.ok)).toBe(true);
  });

  it("catches the tamper demo on a revealed hour through the calls root", async () => {
    const out = await verifyHour(T, revealed, found, true);
    expect(out).toMatchObject({ state: "done", tampered: "calls" });
    expect(out.state === "done" && out.checks.find((c) => c.id === "calls")?.ok).toBe(false);
  });

  it("catches the tamper demo on a still-sealed hour through the record hash", async () => {
    const out = await verifyHour(T, sealed, found, true);
    expect(out).toMatchObject({ state: "done", tampered: "record" });
    expect(out.state === "done" && out.checks.find((c) => c.id === "record")?.ok).toBe(false);
  });

  it("says the memo was not found instead of failing the hash checks", async () => {
    expect(await verifyHour(T, revealed, async () => null, false)).toEqual({
      state: "memo-missing",
      memoSig: "sig",
    });
  });

  it("says Solana was unreachable when the RPC call fails", async () => {
    const down = async () => {
      throw new Error("Solana RPC answered 503");
    };
    expect(await verifyHour(T, revealed, down, false)).toEqual({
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
