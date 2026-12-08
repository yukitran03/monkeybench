import type { EntryAccount } from "@monkeybench/chain";
import type { BuyerDecision } from "@monkeybench/db";
import type { Address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { buyerSummary } from "../src/lib/buyers";

const T = 1796673600;
const a = (s: string) => s as Address;
const teams = [
  { address: "EntFlow", authority: "WFlow", name: "mb-flow+mem" },
  { address: "EntSafe", authority: "WSafe", name: "mb-safety-mem" },
];

const decision = (over: Partial<BuyerDecision>): BuyerDecision => ({
  t: T,
  buyer: "naive",
  team: "mb-flow+mem",
  decision: "paid",
  reason: null,
  amountUsdc: "0.01",
  txSig: "tx",
  verified: true,
  createdAt: new Date(0),
  ...over,
});

const entry = (over: Partial<EntryAccount>): EntryAccount => ({
  seal: a("S"),
  entrant: a("EntFlow"),
  period: a("P"),
  t: T,
  n: 4,
  ps: [5000, 5000, 5000, 5000],
  forfeited: false,
  scored: 4,
  brierHour: 100_000_000,
  monkeysWorseHour: 600,
  monkeysTiedHour: 0,
  at: T + 4000,
  ...over,
});

describe("buyerSummary", () => {
  it("sums what each buyer paid and the quality of what it bought, from the on-chain entries", () => {
    const decisions = [
      decision({}),
      decision({ team: "mb-safety-mem", verified: false }),
      decision({
        buyer: "skeptic",
        decision: "refused",
        reason: "Too early: 3 of 24 hours",
        amountUsdc: null,
        txSig: null,
        verified: null,
      }),
      decision({
        buyer: "skeptic",
        team: "mb-safety-mem",
        decision: "failed",
        reason: "x",
        amountUsdc: null,
        txSig: null,
        verified: null,
      }),
    ];
    const entries = [
      entry({}),
      entry({ entrant: a("EntSafe"), scored: 2, brierHour: 30_000_000, monkeysWorseHour: 200 }),
    ];
    const [naive, skeptic] = ["naive", "skeptic"].map((b) =>
      buyerSummary(decisions, entries, teams).find((s) => s.buyer === b)!,
    );
    expect(naive).toMatchObject({
      paid: 2,
      spentUsdc: 0.02,
      refused: 0,
      failed: 0,
      unverified: 1,
      hoursScored: 2,
      calls: 6,
      monkeysBeaten: 400,
    });
    expect(naive!.brier).toBeCloseTo((1 + 0.3) / 6, 12);
    expect(skeptic).toMatchObject({
      paid: 0,
      spentUsdc: 0,
      refused: 1,
      failed: 1,
      calls: 0,
      brier: null,
      monkeysBeaten: null,
    });
  });

  it("leaves hours not yet revealed out of the quality numbers", () => {
    const summary = buyerSummary([decision({})], [], teams).find((s) => s.buyer === "naive")!;
    expect(summary).toMatchObject({
      paid: 1,
      spentUsdc: 0.01,
      hoursScored: 0,
      calls: 0,
      brier: null,
    });
  });
});

describe("loadBuyers", () => {
  it("shows an empty record, not an error, while the decisions table is not there yet", async () => {
    const { loadBuyers } = await import("../src/lib/buyers");
    const repo = {
      buyerDecisions: async () => {
        throw new Error('relation "buyer_decisions" does not exist');
      },
      currentPeriod: async () => undefined,
    } as unknown as Parameters<typeof loadBuyers>[0];
    const view = await loadBuyers(repo);
    expect(view.decisions).toEqual([]);
    expect(view.summary.map((s) => s.paid)).toEqual([0, 0]);
  });
});
