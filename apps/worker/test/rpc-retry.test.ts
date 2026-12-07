import {
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  SolanaError,
  type RpcTransport,
} from "@solana/kit";
import { describe, expect, it } from "vitest";
import { retryOnTooManyRequests } from "../src/rpc-retry";

const httpError = (statusCode: number) =>
  new SolanaError(SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR, {
    headers: new Headers(),
    message: "Too Many Requests",
    statusCode,
  });

function flaky(failures: number, status = 429) {
  let calls = 0;
  const transport = (async () => {
    calls++;
    if (calls <= failures) throw httpError(status);
    return { ok: true };
  }) as unknown as RpcTransport;
  return { transport, calls: () => calls };
}

const noWait = { sleep: async () => {} };

describe("retryOnTooManyRequests", () => {
  it("retries a 429 and returns the answer", async () => {
    const base = flaky(2);
    const result = await retryOnTooManyRequests(base.transport, noWait)({ payload: {} } as never);
    expect(result).toEqual({ ok: true });
    expect(base.calls()).toBe(3);
  });

  it("gives up after six tries", async () => {
    const base = flaky(10);
    await expect(
      retryOnTooManyRequests(base.transport, noWait)({ payload: {} } as never),
    ).rejects.toThrow();
    expect(base.calls()).toBe(6);
  });

  it("does not retry other errors", async () => {
    const base = flaky(1, 500);
    await expect(
      retryOnTooManyRequests(base.transport, noWait)({ payload: {} } as never),
    ).rejects.toThrow();
    expect(base.calls()).toBe(1);
  });
});
