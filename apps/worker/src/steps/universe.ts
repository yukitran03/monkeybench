import { poolCandidates, selectUniverse, sha256Hex, UNIVERSE_RULES } from "@monkeybench/core";
import type { Ctx } from "../ctx";
import { openArenaRound } from "./arena";

const INFO_TTL_SEC = 24 * 3600;
const MIN_TOKENS = 3;
const TRENDING = "/onchain/networks/solana/trending_pools";

/** Token info from the 24-hour cache, or fetched and cached now. Undefined if CoinGecko fails. */
async function tokenInfo(ctx: Ctx, token: string, T: number): Promise<unknown> {
  const now = ctx.clock.nowSec();
  const cached = await ctx.repo.latestInfo(token, now - INFO_TTL_SEC);
  if (cached !== undefined) return cached;
  const path = `/onchain/networks/solana/tokens/${token}/info`;
  const res = await ctx.cg.get(path);
  await ctx.repo.insertSnapshots([
    {
      t: T,
      token,
      kind: "info",
      path,
      fetchedAt: now,
      status: res.status,
      bodySha256: sha256Hex(res.body),
      body: res.body,
    },
  ]);
  return res.status === 200 ? res.json : undefined;
}

/**
 * Picks the hour's tokens: trending pools (page 2 too if page 1 is short), pool rules, then
 * token safety from cached info. Moves the batch to `universe`, or `skipped` below 3 tokens.
 */
export async function stepUniverse(ctx: Ctx, T: number): Promise<void> {
  const now = ctx.clock.nowSec();
  const pools: unknown[] = [];
  const infos: Record<string, unknown> = {};

  for (const page of [1, 2]) {
    const res = await ctx.cg.get(`${TRENDING}?page=${page}`);
    const data = (res.json as { data?: unknown[] } | null)?.data;
    if (res.status !== 200 || !Array.isArray(data)) break;
    pools.push(...data);
    for (const candidate of poolCandidates({ data: pools }, now)) {
      if (!(candidate.token in infos))
        infos[candidate.token] = await tokenInfo(ctx, candidate.token, T);
    }
    if (selectUniverse({ data: pools }, infos, now).length >= UNIVERSE_RULES.maxTokens) break;
  }

  const universe = selectUniverse({ data: pools }, infos, now);
  if (universe.length < MIN_TOKENS) {
    await ctx.repo.upsertBatch(T, {
      status: "skipped",
      error: `universe: only ${universe.length} tokens passed`,
    });
    return;
  }
  await ctx.repo.upsertBatch(T, { status: "universe", universe });
  await openArenaRound(ctx, T, universe);
}
