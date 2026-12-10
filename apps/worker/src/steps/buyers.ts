import { entryCommitment } from "@monkeybench/chain";
import { verdict } from "@monkeybench/core";
import { address } from "@solana/kit";
import type { Ctx } from "../ctx";
import { BUYERS, teamName } from "../house-agents";

/**
 * The buyers shop for hour T from T+1.5′ to T+9′: the sale opens at T+1′, once the program takes
 * no more seals for T (so bought calls cannot be sealed again as someone else's), and closes at
 * T+10′.
 */
const BUY_FROM_SEC = 90;
const BUY_UNTIL_SEC = 540;
export const PRICE_USDC = "0.01";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Whether bought calls hash to the team's seal on chain, the way the program will check them.
 * Null when the seal cannot be read (yet): that says nothing about the seller.
 */
async function matchesSeal(
  ctx: Ctx,
  team: string,
  T: number,
  body: unknown,
): Promise<boolean | null> {
  const seal = await ctx.solana.sealOf(team, T).catch(() => null);
  if (seal === null) return null;
  const b = (body ?? {}) as { entrant?: unknown; ps?: unknown; saltHex?: unknown };
  try {
    const hash = entryCommitment({
      t: T,
      entrant: address(String(b.entrant)),
      ps: b.ps as number[],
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
 * team. A team whose seal has not landed, or a pair whose chain read failed, is left for a later
 * tick; once paid, a purchase is recorded as paid with its signature whatever follows.
 */
export async function buyArenaCalls(ctx: Ctx, T: number): Promise<void> {
  const open = () => {
    const now = ctx.clock.nowSec();
    return now >= T + BUY_FROM_SEC && now < T + BUY_UNTIL_SEC;
  };
  if (ctx.pay === null || !open()) return;
  const pay = ctx.pay;
  const decided = new Set((await ctx.repo.buyerDecisionsFor(T)).map((d) => `${d.buyer}:${d.team}`));
  for (const entry of await ctx.repo.arenaEntriesFor(T)) {
    if (entry.sealSig === null) continue;
    const team = teamName(entry.team);
    for (const buyer of BUYERS) {
      if (decided.has(`${buyer}:${team}`)) continue;
      if (!open()) return;
      const row = {
        t: T,
        buyer,
        team,
        wallet: entry.authority,
        reason: null,
        amountUsdc: null,
        txSig: null,
        verified: null,
      };
      if (buyer === "skeptic") {
        let card;
        try {
          card = await ctx.solana.teamCard(entry.team, {
            configHash: entry.periodConfigHash,
            startT: entry.periodStartT,
          });
        } catch (error) {
          console.error(`buyer skeptic ${team} ${T}: scorecard unreadable: ${message(error)}`);
          continue; // undecided: the next tick reads again
        }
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
      let bought: { body: unknown; txSig: string };
      try {
        bought = await pay(buyer, url, entry.authority);
      } catch (error) {
        console.error(`buyer ${buyer} ${team} ${T}: ${message(error)}`);
        await ctx.repo.insertBuyerDecision({ ...row, decision: "failed", reason: message(error) });
        continue;
      }
      await ctx.repo.insertBuyerDecision({
        ...row,
        decision: "paid",
        amountUsdc: PRICE_USDC,
        txSig: bought.txSig,
        verified: await matchesSeal(ctx, entry.team, T, bought.body),
      });
    }
  }
}
