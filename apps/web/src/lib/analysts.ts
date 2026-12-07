import { VARIANTS, type Variant } from "@monkeybench/core";

/** What each analyst reads, in the words the site uses. */
export const ANALYST_ABOUT: Record<string, string> = {
  flow: "Reads trades and top traders: who is buying, who is selling, and whether the biggest wallets are in profit.",
  safety:
    "Reads holders and token info: how concentrated the supply is, the developer's share and CoinGecko's GT score.",
  momentum:
    "Reads 1-minute and 1-hour candles: recent returns, volatility, and whether volume is picking up.",
};

/** The variant in a URL segment ("flow%2Bmem" or "flow+mem"), or null for anything else. */
export function parseVariantParam(raw: string): Variant | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return (VARIANTS as readonly string[]).includes(decoded) ? (decoded as Variant) : null;
}
