import { entryCommitment } from "@monkeybench/chain";
import { verdict } from "@monkeybench/core";
import { address } from "@solana/kit";
import type { Ctx } from "../ctx";
import { BUYERS, teamName } from "../house-agents";

/** The buyers shop from T−8′, once the teams have sealed, until T−1′, a minute before the sale closes. */
const BUY_FROM_SEC = 8 * 60;
const BUY_UNTIL_SEC = 60;
export const PRICE_USDC = "0.01";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Whether bought calls hash to the team's seal on chain, the way the program will check them. */
async function matchesSeal(ctx: Ctx, team: string, T: number, body: unknown): Promise<boolean> {
  const seal = await ctx.solana.sealOf(team, T);
  const b = body as { entrant?: string; ps?: number[]; saltHex?: string };
  if (seal === null || typeof b.entrant !== "string" || !Array.isArray(b.ps)) return false;
  try {
    const hash = entryCommitment({
      t: T,
      entrant: address(b.entrant),
      ps: b.ps,
      saltHex: String(b.saltHex),
    });
    return b.entrant === seal.entrant && hash === seal.commitmentHex;
  } catch {
    return false;
  }
}

/**
 * Each buyer decides once per team and hour. The skeptic pays only for a team its on-chain
 * scorecard (in the period the team sealed under) calls Skilled; the naive buyer pays for every
 * team. A team whose seal has not landed is left for a later tick.
 */
export async function buyArenaCalls(ctx: Ctx, T: number): Promise<void> {
  const now = ctx.clock.nowSec();
  if (ctx.pay === null || now < T - BUY_FROM_SEC || now >= T - BUY_UNTIL_SEC) return;
  const decided = new Set((await ctx.repo.buyerDecisionsFor(T)).map((d) => `${d.buyer}:${d.team}`));
  for (const entry of await ctx.repo.arenaEntriesFor(T)) {
    if (entry.sealSig === null) continue;
    const team = teamName(entry.team);
    for (const buyer of BUYERS) {
      if (decided.has(`${buyer}:${team}`)) continue;
      const row = {
        t: T,
        buyer,
        team,
        reason: null,
        amountUsdc: null,
        txSig: null,
        verified: null,
      };
      if (buyer === "skeptic") {
        const card = await ctx.solana.teamCard(entry.team, {
          configHash: entry.periodConfigHash,
          startT: entry.periodStartT,
        });
        const v = verdict(card ?? { hours: 0, missedHours: 0, percentile: null });
        if (v.kind !== "skill") {
          await ctx.repo.insertBuyerDecision({
            ...row,
            decision: "refused",
            reason: `${v.label}: ${v.detail}`,
          });
          continue;
        }
      }
      const url = `${ctx.cfg.X402_SELLER_URL}/api/x402/calls/${encodeURIComponent(team)}/${T}`;
      try {
        const { body, txSig } = await ctx.pay(buyer, url);
        await ctx.repo.insertBuyerDecision({
          ...row,
          decision: "paid",
          amountUsdc: PRICE_USDC,
          txSig,
          verified: await matchesSeal(ctx, entry.team, T, body),
        });
      } catch (error) {
        console.error(`buyer ${buyer} ${team} ${T}: ${message(error)}`);
        await ctx.repo.insertBuyerDecision({ ...row, decision: "failed", reason: message(error) });
      }
    }
  }
}
