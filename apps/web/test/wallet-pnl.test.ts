import { describe, expect, it } from "vitest";
import { loadPnlPanel, parsePnl, topTrader } from "../src/lib/wallet-pnl";

const trade = (from: string, usd: string) => ({
  attributes: { tx_from_address: from, volume_in_usd: usd },
});
const pnlBody = (wallet: string, realized: string, unrealized: string, tokens: number) => ({
  data: {
    attributes: {
      wallet_address: wallet,
      total_realized_pnl_usd: realized,
      total_unrealized_pnl_usd: unrealized,
      total_tokens: tokens,
    },
  },
});

describe("topTrader", () => {
  it("picks the wallet with the largest trade in the pool, skipping wallets already shown", () => {
    const body = {
      data: [trade("walletA", "1500"), trade("walletB", "9000.5"), trade("walletC", "40")],
    };
    expect(topTrader(body, new Set())).toBe("walletB");
    expect(topTrader(body, new Set(["walletB"]))).toBe("walletA");
    expect(topTrader({ nonsense: true }, new Set())).toBeNull();
  });
});

describe("parsePnl", () => {
  it("reads the totals as numbers, and refuses a body without them", () => {
    expect(parsePnl(pnlBody("walletB", "20167.11", "-202.3", 276))).toEqual({
      wallet: "walletB",
      realizedUsd: 20167.11,
      unrealizedUsd: -202.3,
      tokens: 276,
    });
    expect(parsePnl({ data: { attributes: { wallet_address: "x" } } })).toBeNull();
  });
});

/** A fake CoinGecko: trades by pool, PnL by wallet, or an HTTP status for a path. */
function fakeFetch(routes: Record<string, unknown>) {
  const seen: string[] = [];
  const fetcher = async (url: string, init?: { headers?: Record<string, string> }) => {
    seen.push(`${url} key=${init?.headers?.["x-cg-pro-api-key"] ?? ""}`);
    const path = url.replace("https://pro-api.coingecko.com/api/v3", "");
    const hit = Object.entries(routes).find(([p]) => path.startsWith(p));
    if (hit === undefined) return new Response("not found", { status: 404 });
    if (typeof hit[1] === "number") return new Response("", { status: hit[1] });
    return Response.json(hit[1]);
  };
  return { fetcher, seen };
}

describe("loadPnlPanel", () => {
  const routes = {
    "/onchain/networks/solana/pools/poolA/trades": { data: [trade("w1", "5000")] },
    "/onchain/networks/solana/pools/poolB/trades": {
      data: [trade("w1", "8000"), trade("w2", "3000")],
    },
    "/onchain/wallets/w1/pnl": pnlBody("w1", "100", "5", 3),
    "/onchain/wallets/w2/pnl": pnlBody("w2", "-50", "0", 7),
  };

  it("shows the biggest trader of each pool, one wallet once, with the time it was read", async () => {
    const { fetcher, seen } = fakeFetch(routes);
    const panel = await loadPnlPanel({
      key: "fake-key",
      pools: ["poolA", "poolB"],
      fetcher,
      now: 1_797_256_800,
    });
    expect(panel).toEqual({
      asOf: 1_797_256_800,
      rows: [
        { wallet: "w1", pool: "poolA", realizedUsd: 100, unrealizedUsd: 5, tokens: 3 },
        { wallet: "w2", pool: "poolB", realizedUsd: -50, unrealizedUsd: 0, tokens: 7 },
      ],
    });
    expect(seen.every((s) => s.endsWith("key=fake-key"))).toBe(true);
  });

  it("returns null without a key, on a refused key, or when no wallet could be read", async () => {
    expect(
      await loadPnlPanel({
        key: undefined,
        pools: ["poolA"],
        fetcher: fakeFetch(routes).fetcher,
        now: 0,
      }),
    ).toBeNull();
    const refused = fakeFetch({ ...routes, "/onchain/wallets/w1/pnl": 401 });
    expect(
      await loadPnlPanel({ key: "k", pools: ["poolA"], fetcher: refused.fetcher, now: 0 }),
    ).toBeNull();
    const empty = fakeFetch({});
    expect(
      await loadPnlPanel({ key: "k", pools: ["poolA"], fetcher: empty.fetcher, now: 0 }),
    ).toBeNull();
  });

  it("returns null when CoinGecko does not answer in time", async () => {
    const hang = async () => {
      throw new DOMException("timed out", "TimeoutError");
    };
    expect(await loadPnlPanel({ key: "k", pools: ["poolA"], fetcher: hang, now: 0 })).toBeNull();
  });
});
