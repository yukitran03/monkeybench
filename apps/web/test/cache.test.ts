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

describe("createCache with staleMs", () => {
  it("answers at once with the old value after it expires, and loads the new one behind it", async () => {
    let now = 0;
    const { cached } = createCache({ max: 10, now: () => now, staleMs: 10_000 });
    expect(await cached("k", 1_000, async () => "old")).toBe("old");
    now = 2_000;
    let finish!: (v: string) => void;
    let loads = 0;
    const slow = () => {
      loads++;
      return new Promise<string>((resolve) => (finish = resolve));
    };
    expect(await cached("k", 1_000, slow)).toBe("old");
    // A second reader while the load runs neither waits nor starts another load.
    expect(await cached("k", 1_000, slow)).toBe("old");
    expect(loads).toBe(1);
    finish("new");
    await Promise.resolve();
    expect(await cached("k", 1_000, slow)).toBe("new");
    expect(loads).toBe(1);
  });

  it("keeps the old value when the new load fails, and tries again on a later read", async () => {
    let now = 0;
    const { cached } = createCache({ max: 10, now: () => now, staleMs: 10_000 });
    await cached("k", 1_000, async () => "good");
    now = 2_000;
    expect(
      await cached("k", 1_000, () => Promise.reject(new Error("Solana RPC answered 429"))),
    ).toBe("good");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await cached("k", 1_000, async () => "fresh")).toBe("good");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await cached("k", 1_000, async () => "unused")).toBe("fresh");
  });

  it("past staleMs it waits for the new value, but still falls back to the old one on failure", async () => {
    let now = 0;
    const { cached } = createCache({ max: 10, now: () => now, staleMs: 5_000, keepMs: 60_000 });
    await cached("k", 1_000, async () => "old");
    now = 20_000;
    expect(await cached("k", 1_000, async () => "new")).toBe("new");
    now = 40_000;
    expect(await cached("k", 1_000, () => Promise.reject(new Error("down")))).toBe("new");
  });

  it("lets one key ask for fresh values only, still falling back to the old one on failure", async () => {
    let now = 0;
    const { cached } = createCache({ max: 10, now: () => now, staleMs: 60_000 });
    await cached("live", 1_000, async () => "old", { staleMs: 0 });
    now = 2_000;
    expect(await cached("live", 1_000, async () => "new", { staleMs: 0 })).toBe("new");
    now = 4_000;
    expect(
      await cached("live", 1_000, () => Promise.reject(new Error("down")), { staleMs: 0 }),
    ).toBe("new");
  });

  it("still throws when there is no value to fall back to", async () => {
    const { cached } = createCache({ max: 10, staleMs: 10_000 });
    await expect(cached("k", 1_000, () => Promise.reject(new Error("down")))).rejects.toThrow(
      "down",
    );
  });

  it("starts a new load when the one in flight is older than the ttl, so a hung load can't block", async () => {
    let now = 0;
    const { cached } = createCache({ max: 10, now: () => now, staleMs: 60_000 });
    await cached("k", 1_000, async () => "old");
    now = 2_000;
    let loads = 0;
    expect(
      await cached("k", 1_000, () => {
        loads++;
        return new Promise<string>(() => {});
      }),
    ).toBe("old");
    now = 4_000;
    expect(await cached("k", 1_000, async () => (loads++, "new"))).toBe("old");
    await Promise.resolve();
    expect(loads).toBe(2);
    expect(await cached("k", 1_000, async () => "unused")).toBe("new");
  });

  it("evicts the least recently read key when full, so keys read often keep their fallback", async () => {
    let now = 0;
    const { cached } = createCache({ max: 3, now: () => now, staleMs: 10_000, keepMs: 86_400_000 });
    await cached("busy", 1_000, async () => "kept");
    await cached("a", 1_000, async () => 1);
    await cached("b", 1_000, async () => 2);
    await cached("busy", 1_000, async () => "unused"); // read again: now the most recent
    await cached("c", 1_000, async () => 3); // full: evicts "a", not "busy"
    now = 5_000;
    expect(await cached("busy", 1_000, () => Promise.reject(new Error("429")))).toBe("kept");
  });

  it("an older load failing does not drop a newer load still running for a key never loaded", async () => {
    let now = 0;
    const { cached } = createCache({ max: 10, now: () => now, staleMs: 10_000 });
    let failOld!: (e: Error) => void;
    const old = cached("k", 1_000, () => new Promise<string>((_, reject) => (failOld = reject)));
    now = 2_000;
    let finishNew!: (v: string) => void;
    const fresh = cached("k", 1_000, () => new Promise<string>((resolve) => (finishNew = resolve)));
    failOld(new Error("boom"));
    await expect(old).rejects.toThrow("boom");
    finishNew("new");
    expect(await fresh).toBe("new");
    let loads = 0;
    expect(await cached("k", 1_000, async () => (loads++, "third"))).toBe("new");
    expect(loads).toBe(0);
  });
});
