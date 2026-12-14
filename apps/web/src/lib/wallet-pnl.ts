/**
 * "PnL is not proof": the biggest traders in the newest hour's pools, with the profit and loss
 * CoinGecko's Wallet PnL reports for them. Display only: nothing here feeds scoring, settlement
 * or a verdict. Server side only, since it sends the CoinGecko key.
 */

const BASE = "https://pro-api.coingecko.com/api/v3";
const POOLS = 3;
const TIMEOUT_MS = 5_000;

export interface PnlRow {
  wallet: string;
  /** The pool whose biggest trade led to this wallet. */
  pool: string;
  realizedUsd: number;
  unrealizedUsd: number;
  tokens: number;
}

export interface PnlPanel {
  /** When CoinGecko was read (unix seconds). */
  asOf: number;
  rows: PnlRow[];
}

type Fetcher = (
  url: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal },
) => Promise<Response>;

/** The wallet behind the pool's largest trade that isn't already shown, or null. */
export function topTrader(body: unknown, taken: ReadonlySet<string>): string | null {
  const list = (body as { data?: unknown })?.data;
  if (!Array.isArray(list)) return null;
  let best: { wallet: string; usd: number } | null = null;
  for (const t of list) {
    const a = (t as { attributes?: { tx_from_address?: unknown; volume_in_usd?: unknown } })
      ?.attributes;
    const wallet = typeof a?.tx_from_address === "string" ? a.tx_from_address : null;
    const usd = Number(a?.volume_in_usd);
    if (wallet === null || taken.has(wallet) || !Number.isFinite(usd)) continue;
    if (best === null || usd > best.usd) best = { wallet, usd };
  }
  return best?.wallet ?? null;
}

/** A wallet's totals from a Wallet PnL response, or null when any is missing. */
export function parsePnl(body: unknown): Omit<PnlRow, "pool"> | null {
  const a = (body as { data?: { attributes?: Record<string, unknown> } })?.data?.attributes;
  const realized = Number(a?.total_realized_pnl_usd);
  const unrealized = Number(a?.total_unrealized_pnl_usd);
  const tokens = Number(a?.total_tokens);
  if (typeof a?.wallet_address !== "string" || a?.total_realized_pnl_usd === undefined) return null;
  if (![realized, unrealized, tokens].every(Number.isFinite)) return null;
  return { wallet: a.wallet_address, realizedUsd: realized, unrealizedUsd: unrealized, tokens };
}

/**
 * Reads the panel: for each of the first three pools, its biggest trader, then that wallet's PnL.
 * The pools are read in parallel, so a cold read costs two round trips.
 * Null on any failure (no key, a refused or expired key, a missing route, a timeout, a second
 * 429), so the page shows nothing rather than numbers it couldn't read.
 */
export async function loadPnlPanel(deps: {
  key: string | undefined;
  pools: readonly string[];
  fetcher?: Fetcher;
  now: number;
}): Promise<PnlPanel | null> {
  const { key, pools, now } = deps;
  const fetcher: Fetcher = deps.fetcher ?? ((url, init) => fetch(url, init));
  if (!key || pools.length === 0) return null;
  const get = async (path: string): Promise<unknown> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetcher(`${BASE}${path}`, {
        headers: { "x-cg-pro-api-key": key },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 429 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 1_000));
        continue;
      }
      if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
      return res.json();
    }
    throw new Error("CoinGecko 429");
  };
  try {
    // The pools' trades in parallel, then one wallet per pool (each shown once), then their PnL.
    const chosen = pools.slice(0, POOLS);
    const trades = await Promise.all(
      chosen.map((pool) =>
        get(`/onchain/networks/solana/pools/${pool}/trades?trade_volume_in_usd_greater_than=1000`),
      ),
    );
    const taken = new Set<string>();
    const picks: { pool: string; wallet: string }[] = [];
    chosen.forEach((pool, i) => {
      const wallet = topTrader(trades[i], taken);
      if (wallet === null) return;
      taken.add(wallet);
      picks.push({ pool, wallet });
    });
    const pnls = await Promise.all(
      picks.map((p) => get(`/onchain/wallets/${p.wallet}/pnl?networks=solana`)),
    );
    const rows: PnlRow[] = [];
    picks.forEach((p, i) => {
      const pnl = parsePnl(pnls[i]);
      if (pnl !== null) rows.push({ ...pnl, pool: p.pool });
    });
    return rows.length === 0 ? null : { asOf: now, rows };
  } catch {
    return null;
  }
}
