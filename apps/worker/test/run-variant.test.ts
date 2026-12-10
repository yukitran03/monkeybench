import { describe, expect, it } from "vitest";
import { runVariant } from "../src/run-variant";
import type { Provider } from "../src/ctx";

const tokens = [
  { token: "tokA", symbol: "AAA", c: 0.009, features: {} },
  { token: "tokB", symbol: "BBB", c: 0.012, features: {} },
];
const T = 1_796_623_200;

/** A provider that answers each call with the next scripted reply (or throws it if it is an Error). */
function scripted(replies: unknown[]): Provider & { calls: number } {
  const provider = {
    name: "fake" as const,
    calls: 0,
    async callJson(): Promise<unknown> {
      const reply = replies[Math.min(provider.calls, replies.length - 1)];
      provider.calls++;
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
  return provider;
}

const good = {
  calls: [
    { token: "tokA", p: 0.3, reason: "flat" },
    { token: "tokB", p: 0.6, reason: "buyers" },
  ],
};
const clock = { nowSec: () => T - 12 * 60 };
const opts = { deadlineSec: T - 4 * 60, clock, retryDelayMs: 0 };

describe("runVariant", () => {
  it("retries an error and returns valid calls", async () => {
    const provider = scripted([new Error("bad json"), good]);
    const calls = await runVariant(provider, "flow+mem", T, tokens, [], opts);
    expect(calls.map((c) => [c.token, c.p])).toEqual([
      ["tokA", 0.3],
      ["tokB", 0.6],
    ]);
    expect(calls[0]).toMatchObject({ variant: "flow+mem", analyst: "flow", memory: true });
    expect(provider.calls).toBe(2);
  });

  it("rejects p outside [0.01, 0.99]", async () => {
    const outOfRange = {
      calls: [
        { token: "tokA", p: 1.2, reason: "x" },
        { token: "tokB", p: 0.5, reason: "y" },
      ],
    };
    const provider = scripted([outOfRange, good]);
    await runVariant(provider, "flow+mem", T, tokens, [], opts);
    expect(provider.calls).toBe(2);
  });

  it("rejects a reply that misses or repeats a token", async () => {
    const missing = { calls: [{ token: "tokA", p: 0.3, reason: "x" }] };
    const repeated = {
      calls: [
        { token: "tokA", p: 0.3, reason: "x" },
        { token: "tokA", p: 0.4, reason: "y" },
      ],
    };
    const provider = scripted([missing, repeated, good]);
    await runVariant(provider, "safety-mem", T, tokens, [], opts);
    expect(provider.calls).toBe(3);
  });

  it("accepts a call that names its token by symbol", async () => {
    // Seen live on 10 Dec 12:00 UTC: Claude kept writing the symbol "TWO" for a mint address.
    const bySymbol = {
      calls: [
        { token: "tokA", p: 0.3, reason: "x" },
        { token: "bbb", p: 0.6, reason: "y" },
      ],
    };
    const provider = scripted([bySymbol]);
    const calls = await runVariant(provider, "flow-mem", T, tokens, [], opts);
    expect(calls.map((c) => [c.token, c.p])).toEqual([
      ["tokA", 0.3],
      ["tokB", 0.6],
    ]);
    expect(provider.calls).toBe(1);
  });

  it("rejects a symbol that two tokens share", async () => {
    const twins = [
      { token: "tokA", symbol: "DUP", c: 0.009, features: {} },
      { token: "tokB", symbol: "DUP", c: 0.012, features: {} },
    ];
    const ambiguous = {
      calls: [
        { token: "tokA", p: 0.3, reason: "x" },
        { token: "DUP", p: 0.6, reason: "y" },
      ],
    };
    const provider = scripted([ambiguous, good]);
    await runVariant(provider, "flow-mem", T, twins, [], opts);
    expect(provider.calls).toBe(2);
  });

  it("gives up once the deadline has passed", async () => {
    let now = T - 5 * 60;
    const late = { nowSec: () => (now += 60) };
    const provider = scripted([new Error("still bad")]);
    await expect(
      runVariant(provider, "momentum-mem", T, tokens, [], {
        deadlineSec: T - 4 * 60,
        clock: late,
        retryDelayMs: 0,
      }),
    ).rejects.toThrow(/deadline/);
  });

  it("cuts reasons to 200 characters", async () => {
    const long = {
      calls: [
        { token: "tokA", p: 0.3, reason: "x".repeat(500) },
        { token: "tokB", p: 0.6, reason: "ok" },
      ],
    };
    const calls = await runVariant(scripted([long]), "flow-mem", T, tokens, [], opts);
    expect(calls[0]?.reason).toHaveLength(200);
  });
});
