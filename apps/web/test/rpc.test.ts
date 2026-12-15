import { afterEach, describe, expect, it, vi } from "vitest";
import { rpc } from "../src/lib/verify";

afterEach(() => vi.unstubAllGlobals());

describe("rpc", () => {
  it("waits and retries when the RPC answers 429", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls++;
      if (calls < 3) return new Response("slow down", { status: 429 });
      return Response.json({ jsonrpc: "2.0", id: 1, result: 42 });
    });
    await expect(rpc<number>("http://rpc.test", "getSlot", [], { waitMs: 0 })).resolves.toBe(42);
    expect(calls).toBe(3);
  });

  it("gives up on an RPC that never answers instead of waiting forever", async () => {
    vi.stubGlobal(
      "fetch",
      (_url: string, init: RequestInit) =>
        new Promise((_, reject) =>
          init.signal?.addEventListener("abort", () => reject(new Error("timed out"))),
        ),
    );
    await expect(
      rpc<number>("http://rpc.test", "getSlot", [], { waitMs: 0, timeoutMs: 20 }),
    ).rejects.toThrow();
  });
});
