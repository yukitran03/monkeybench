import { z } from "zod";
import { costThreshold } from "./settle";

/** A token picked for this hour, with the pool whose candles will settle its calls. */
export interface UniverseEntry {
  token: string;
  symbol: string;
  pool: string;
  reserveUsd: number;
  c: number;
  rank: number;
}

export const UNIVERSE_RULES = {
  minReserveUsd: 50_000,
  minVolumeH1Usd: 10_000,
  minPoolAgeSec: 7_200,
  maxTokens: 10,
} as const;

/** Majors and stablecoins that can appear as a pool's base token; they are not the long tail. */
const NOT_LONG_TAIL = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);

const trendingSchema = z.object({
  data: z.array(
    z.object({
      attributes: z.object({
        address: z.string(),
        pool_created_at: z.string().nullable().optional(),
        reserve_in_usd: z.string().nullable().optional(),
        volume_usd: z.object({ h1: z.string().nullable().optional() }).optional(),
      }),
      relationships: z.object({
        base_token: z.object({ data: z.object({ id: z.string() }) }),
      }),
    }),
  ),
});

const infoSchema = z.object({
  data: z.object({
    attributes: z.object({
      symbol: z.string().nullable().optional(),
      mint_authority: z.string().nullable().optional(),
      freeze_authority: z.string().nullable().optional(),
      is_honeypot: z.string().nullable().optional(),
      launchpad_details: z
        .object({ completed: z.boolean().nullable().optional() })
        .nullable()
        .optional(),
    }),
  }),
});

function toNumber(value: string | null | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Token address from a relationship id such as "solana_<address>". */
export function tokenFromId(id: string): string {
  return id.startsWith("solana_") ? id.slice("solana_".length) : id;
}

/**
 * CoinGecko reports authorities as "no" (revoked), "yes" (present), null (unknown) or an address.
 * Only "no" and unknown count as absent.
 */
function hasAuthority(value: string | null | undefined): boolean {
  return value != null && value !== "no";
}

/** True when the token's info shows no mint or freeze authority, no honeypot and no unfinished launch. */
export function passesSafety(rawInfo: unknown): boolean {
  const parsed = infoSchema.safeParse(rawInfo);
  if (!parsed.success) return false;
  const a = parsed.data.data.attributes;
  if (hasAuthority(a.mint_authority) || hasAuthority(a.freeze_authority)) return false;
  if (a.is_honeypot === "yes") return false;
  if (a.launchpad_details != null && a.launchpad_details.completed === false) return false;
  return true;
}

/** Trending pools that pass the pool-level rules, in trending order, one pool per token. */
export function poolCandidates(trending: unknown, nowSec: number): Omit<UniverseEntry, "symbol">[] {
  const parsed = trendingSchema.safeParse(trending);
  if (!parsed.success) return [];
  const seen = new Set<string>();
  const out: Omit<UniverseEntry, "symbol">[] = [];
  parsed.data.data.forEach((p, i) => {
    const token = tokenFromId(p.relationships.base_token.data.id);
    if (seen.has(token) || NOT_LONG_TAIL.has(token)) return;
    seen.add(token);
    const reserveUsd = toNumber(p.attributes.reserve_in_usd);
    const createdMs = p.attributes.pool_created_at ? Date.parse(p.attributes.pool_created_at) : NaN;
    const ageSec = Number.isFinite(createdMs) ? nowSec - createdMs / 1000 : -1;
    if (reserveUsd < UNIVERSE_RULES.minReserveUsd) return;
    if (toNumber(p.attributes.volume_usd?.h1) < UNIVERSE_RULES.minVolumeH1Usd) return;
    if (ageSec < UNIVERSE_RULES.minPoolAgeSec) return;
    out.push({
      token,
      pool: p.attributes.address,
      reserveUsd,
      c: costThreshold(reserveUsd),
      rank: i + 1,
    });
  });
  return out;
}

/**
 * Picks up to 10 long-tail tokens for the hour from trending pools and each token's info.
 * A token without info is excluded, because its safety can't be checked.
 */
export function selectUniverse(
  trending: unknown,
  infos: Record<string, unknown>,
  nowSec: number,
): UniverseEntry[] {
  const picked: UniverseEntry[] = [];
  for (const candidate of poolCandidates(trending, nowSec)) {
    if (picked.length >= UNIVERSE_RULES.maxTokens) break;
    const rawInfo = infos[candidate.token];
    if (!passesSafety(rawInfo)) continue;
    const symbol = infoSchema.parse(rawInfo).data.attributes.symbol ?? candidate.token.slice(0, 6);
    picked.push({ ...candidate, symbol });
  }
  return picked;
}
