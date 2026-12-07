import { describe, expect, it } from "vitest";
import { buildBatch, type CallRow } from "../src/index";

const universe = [
  { token: "tokA", symbol: "AAA", pool: "poolA", reserveUsd: 100000, c: 0.009, rank: 1 },
  { token: "tokB", symbol: "BBB", pool: "poolB", reserveUsd: 80000, c: 0.01, rank: 2 },
];
const calls: CallRow[] = [
  { variant: "flow+mem", analyst: "flow", memory: true, token: "tokA", p: 0.3, reason: "a" },
  { variant: "flow+mem", analyst: "flow", memory: true, token: "tokB", p: 0.6, reason: "b" },
  { variant: "flow-mem", analyst: "flow", memory: false, token: "tokA", p: 0.2, reason: "c" },
  { variant: "flow-mem", analyst: "flow", memory: false, token: "tokB", p: 0.4, reason: "d" },
];
const input = {
  t: 1_796_623_200,
  universe,
  snapshotRoot: "ab".repeat(32),
  calls,
  lessonSetHashes: { flow: "cd".repeat(32) },
  configHash: "ef".repeat(32),
  periodId: 1,
};

describe("buildBatch", () => {
  it("does not depend on the order of the calls", () => {
    expect(buildBatch({ ...input, calls: [...calls].reverse() })).toEqual(buildBatch(input));
  });

  it("changes its hash when one probability changes", () => {
    const changed = calls.map((c, i) => (i === 2 ? { ...c, p: 0.21 } : c));
    expect(buildBatch({ ...input, calls: changed }).hash).not.toBe(buildBatch(input).hash);
  });

  it("records the call count and seals calls by root, without revealing them", () => {
    const batch = buildBatch(input);
    const json = JSON.parse(batch.json) as Record<string, unknown>;
    expect(batch.callCount).toBe(4);
    expect(json.callCount).toBe(4);
    expect(json.callsRoot).toBe(batch.callsRoot);
    expect(batch.json).not.toContain("0.21");
    expect(batch.json).not.toContain('"p"');
  });

  it("seals the reasons too, so a reason shown later is the one written before T", () => {
    const reworded = calls.map((c) => ({ ...c, reason: c.reason + "!" }));
    expect(buildBatch({ ...input, calls: reworded }).hash).not.toBe(buildBatch(input).hash);
  });
});
