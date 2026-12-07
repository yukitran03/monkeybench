import { describe, expect, it } from "vitest";
import { createCache } from "../src/lib/cache";

describe("createCache", () => {
  it("keeps at most `max` entries, dropping expired and then the oldest", async () => {
    let now = 0;
    const { cached, size } = createCache({ max: 3, now: () => now });
    for (let i = 0; i < 5; i++) await cached(`k${i}`, 1_000, async () => i);
    expect(size()).toBe(3);
    now = 5_000;
    await cached("fresh", 1_000, async () => "x");
    expect(size()).toBe(1);
  });

  it("a late failure does not remove a newer entry under the same key", async () => {
    let now = 0;
    const { cached } = createCache({ max: 10, now: () => now });
    let fail!: (e: Error) => void;
    const first = cached("k", 1_000, () => new Promise<number>((_, reject) => (fail = reject)));
    now = 2_000;
    expect(await cached("k", 1_000, async () => 2)).toBe(2);
    fail(new Error("boom"));
    await expect(first).rejects.toThrow("boom");
    let calls = 0;
    expect(await cached("k", 1_000, async () => ++calls)).toBe(2);
    expect(calls).toBe(0);
  });
});
