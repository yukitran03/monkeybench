import { afterEach, describe, expect, it, vi } from "vitest";
import { shouldWarm, startWarmer } from "../src/lib/warm";

afterEach(() => vi.useRealTimers());

describe("shouldWarm", () => {
  const server = { NEXT_RUNTIME: "nodejs", NODE_ENV: "production", DATABASE_URL: "postgres://x" };

  it("warms a running production server that has a database", () => {
    expect(shouldWarm(server)).toBe(true);
  });

  it("never warms during a build, in development or tests, on the edge, or without a database", () => {
    expect(shouldWarm({ ...server, NEXT_PHASE: "phase-production-build" })).toBe(false);
    expect(shouldWarm({ ...server, NODE_ENV: "development" })).toBe(false);
    expect(shouldWarm({ ...server, NODE_ENV: "test" })).toBe(false);
    expect(shouldWarm({ ...server, NEXT_RUNTIME: "edge" })).toBe(false);
    expect(shouldWarm({ ...server, DATABASE_URL: undefined })).toBe(false);
  });
});

describe("startWarmer", () => {
  it("touches the data at once and then every interval, never two at a time", async () => {
    vi.useFakeTimers();
    let runs = 0;
    let finish!: () => void;
    const stop = startWarmer(() => {
      runs++;
      return new Promise<void>((resolve) => (finish = resolve));
    }, 30_000);
    expect(runs).toBe(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(runs).toBe(1); // the first is still running
    finish();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(runs).toBe(2);
    stop();
    finish();
    await vi.advanceTimersByTimeAsync(90_000);
    expect(runs).toBe(2);
  });

  it("keeps going after a failed touch", async () => {
    vi.useFakeTimers();
    let runs = 0;
    const stop = startWarmer(async () => {
      runs++;
      throw new Error("Solana RPC answered 429");
    }, 30_000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(runs).toBe(3);
    stop();
  });
});
