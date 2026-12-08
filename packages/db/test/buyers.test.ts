import { beforeEach, describe, expect, it } from "vitest";
import { createRepo, type Repo } from "../src/index";
import { createTestDb } from "../src/migrate";

let repo: Repo;

beforeEach(async () => {
  repo = createRepo(await createTestDb());
});

const paid = {
  t: 7200,
  buyer: "naive",
  team: "mb-flow+mem",
  wallet: "WalletFlow",
  decision: "paid" as const,
  reason: null,
  amountUsdc: "0.01",
  txSig: "sig-1",
  verified: true,
};

describe("buyer decisions", () => {
  it("records one decision per buyer, team and hour; a second insert is ignored", async () => {
    expect(await repo.insertBuyerDecision(paid)).toBe(true);
    expect(await repo.insertBuyerDecision({ ...paid, txSig: "sig-2" })).toBe(false);
    expect(
      await repo.insertBuyerDecision({
        ...paid,
        buyer: "skeptic",
        decision: "refused",
        reason: "Too early: 3 of 24 hours",
        amountUsdc: null,
        txSig: null,
        verified: null,
      }),
    ).toBe(true);
    const rows = await repo.buyerDecisionsFor(7200);
    expect(rows.map((r) => [r.buyer, r.decision, r.txSig])).toEqual([
      ["naive", "paid", "sig-1"],
      ["skeptic", "refused", null],
    ]);
  });

  it("returns every decision from a period's first hour on, with no row limit", async () => {
    for (let i = 0; i < 30; i++)
      await repo.insertBuyerDecision({ ...paid, t: 3600 * i, team: `team-${i}` });
    const since = await repo.buyerDecisionsSince(3600 * 10);
    expect(since).toHaveLength(20);
    expect(Math.min(...since.map((d) => d.t))).toBe(36000);
  });

  it("lists decisions newest hour first", async () => {
    await repo.insertBuyerDecision(paid);
    await repo.insertBuyerDecision({ ...paid, t: 10800 });
    expect((await repo.buyerDecisions({ limit: 10 })).map((r) => r.t)).toEqual([10800, 7200]);
  });
});
