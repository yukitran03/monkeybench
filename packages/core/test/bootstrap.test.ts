import { describe, expect, it } from "vitest";
import { bootstrapCI, pairedDelta, sha256Hex } from "../src/index";

const pairs = Array.from({ length: 20 }, (_, batch) =>
  Array.from({ length: 5 }, (_, k) => ({
    pOn: 0.5 + ((batch * 7 + k * 3) % 10) / 25,
    pOff: 0.5,
    y: ((batch + k) % 3 === 0 ? 1 : 0) as 0 | 1,
    batch,
  })),
).flat();

describe("bootstrapCI", () => {
  it("is deterministic for a fixed seed", () => {
    const seed = sha256Hex("boot");
    expect(bootstrapCI(pairs, 500, seed)).toEqual(bootstrapCI(pairs, 500, seed));
  });

  it("brackets the point estimate", () => {
    const { lo, hi } = bootstrapCI(pairs, 1000, sha256Hex("boot"));
    const delta = pairedDelta(pairs);
    expect(lo).toBeLessThanOrEqual(delta);
    expect(hi).toBeGreaterThanOrEqual(delta);
    expect(lo).toBeLessThan(hi);
  });
});
