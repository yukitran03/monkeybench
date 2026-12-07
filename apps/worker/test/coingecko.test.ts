import { describe, expect, it, vi } from "vitest";
import { createCoinGecko } from "../src/coingecko";

const KEY = "CG-test-key-123";

function response(status: number, body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers });
}

describe("createCoinGecko", () => {
  it("sends the pro API key header to the pro base URL", async () => {
    const fetch = vi.fn(async () => response(200, '{"data":[]}'));
    await createCoinGecko({ apiKey: KEY, fetch }).get("/onchain/networks/solana/trending_pools");
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools");
    expect(new Headers(init.headers).get("x-cg-pro-api-key")).toBe(KEY);
  });

  it("keeps the body byte-for-byte and parses JSON", async () => {
    const body = '{ "data" :\n [1, 2] }';
    const fetch = vi.fn(async () => response(200, body));
    const res = await createCoinGecko({ apiKey: KEY, fetch }).get("/ping");
    expect(res.body).toBe(body);
    expect(res.json).toEqual({ data: [1, 2] });
    expect(res.status).toBe(200);
    expect(res.path).toBe("/ping");
  });

  it("retries a 500 and returns the later success", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(response(500, "oops"))
      .mockResolvedValueOnce(response(200, "{}"));
    const res = await createCoinGecko({ apiKey: KEY, fetch, sleep: async () => {} }).get("/ping");
    expect(res.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("honors Retry-After on 429 and returns the last status after the retries run out", async () => {
    const fetch = vi.fn(async () => response(429, "slow down", { "retry-after": "2" }));
    const sleep = vi.fn(async () => {});
    const res = await createCoinGecko({ apiKey: KEY, fetch, sleep, maxRetries: 2 }).get("/ping");
    expect(res.status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it("never puts the key in the path or in errors", async () => {
    const fetch = vi.fn(async () => {
      throw new Error("network down");
    });
    const client = createCoinGecko({ apiKey: KEY, fetch, sleep: async () => {}, maxRetries: 1 });
    const error = await client.get("/ping").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(String((error as Error).message)).not.toContain(KEY);
    expect(String((error as Error).message)).toContain("/ping");
  });
});
