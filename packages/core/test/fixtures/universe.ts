/** Trimmed shapes of CoinGecko onchain responses (field paths as returned on 2026-12-07). */
export const NOW = Date.parse("2026-12-07T05:00:00Z") / 1000;

export function pool(
  token: string,
  opts: { reserve?: string; volH1?: string; createdHoursAgo?: number; address?: string },
) {
  const created = new Date((NOW - (opts.createdHoursAgo ?? 24) * 3600) * 1000).toISOString();
  return {
    id: `solana_${opts.address ?? `pool-${token}`}`,
    type: "pool",
    attributes: {
      address: opts.address ?? `pool-${token}`,
      name: `${token} / SOL`,
      pool_created_at: created,
      reserve_in_usd: opts.reserve ?? "120000.5",
      volume_usd: { m5: "1000", h1: opts.volH1 ?? "25000.1", h6: "90000", h24: "300000" },
    },
    relationships: {
      base_token: { data: { id: `solana_${token}`, type: "token" } },
      quote_token: {
        data: { id: "solana_So11111111111111111111111111111111111111112", type: "token" },
      },
    },
  };
}

export function info(
  token: string,
  opts: {
    mint?: string | null;
    freeze?: string | null;
    honeypot?: string;
    completed?: boolean | null;
  } = {},
) {
  return {
    data: {
      id: `solana_${token}`,
      type: "token",
      attributes: {
        address: token,
        symbol: token.toUpperCase().slice(0, 6),
        mint_authority: opts.mint === undefined ? null : opts.mint,
        freeze_authority: opts.freeze === undefined ? null : opts.freeze,
        is_honeypot: opts.honeypot ?? "unknown",
        launchpad_details:
          opts.completed === undefined || opts.completed === null
            ? null
            : { graduation_percentage: 100, completed: opts.completed },
        gt_score: 58.1,
      },
    },
  };
}
