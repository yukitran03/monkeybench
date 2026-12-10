import type { EntryAccount } from "@monkeybench/chain";
import type { BuyerDecision } from "@monkeybench/db";
import type { Address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { buyerSummary, spendByVerdict } from "../src/lib/buyers";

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
  wallet: "WFlow",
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
      decision({ team: "mb-safety-mem", wallet: "WSafe", verified: false }),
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
        wallet: "WSafe",
        decision: "failed",
        reason: "x",
        amountUsdc: null,
        txSig: null,
        verified: null,
      }),
    ];
    const entries = [
      entry({}),
      entry({
        entrant: a("EntSafe"),
        scored: 2,
        brierHour: 30_000_000,
        monkeysWorseHour: 200,
        monkeysTiedHour: 100,
      }),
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
      monkeysBeaten: (600 + 250) / 2,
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

  it("scores a purchase from the paid team's own entrant, not from a namesake", () => {
    const squatter = { address: "EntFake", authority: "WFake", name: "mb-flow+mem" };
    const entries = [entry({}), entry({ entrant: a("EntFake"), brierHour: 400_000_000 })];
    const naive = buyerSummary([decision({})], entries, [...teams, squatter]).find(
      (s) => s.buyer === "naive",
    )!;
    expect(naive.brier).toBeCloseTo(0.25, 12);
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
      buyerDecisionsSince: async () => {
        throw new Error('relation "buyer_decisions" does not exist');
      },
      periodForHour: async () => undefined,
      currentPeriod: async () => undefined,
    } as unknown as Parameters<typeof loadBuyers>[0];
    const view = await loadBuyers(repo);
    expect(view.decisions).toEqual([]);
    expect(view.summary.map((s) => s.paid)).toEqual([0, 0]);
  });
});

describe("spendByVerdict", () => {
  const skeptic = (over: Partial<BuyerDecision>) =>
    decision({ buyer: "skeptic", amountUsdc: null, txSig: null, verified: null, ...over });

  it("files each payment under what the chain said of the team that hour", () => {
    const rows = spendByVerdict([
      decision({ wallet: "WFlow" }),
      skeptic({
        wallet: "WFlow",
        decision: "refused",
        reason: "No edge yet: beats 512 of 1,000 monkeys",
      }),
      decision({ wallet: "WSafe", team: "mb-safety-mem" }),
      skeptic({
        wallet: "WSafe",
        team: "mb-safety-mem",
        decision: "refused",
        reason: "Too early: 3 of 24 hours",
      }),
      decision({ t: T + 3600, wallet: "WSafe", team: "mb-safety-mem" }),
      skeptic({
        t: T + 3600,
        wallet: "WSafe",
        team: "mb-safety-mem",
        decision: "paid",
        amountUsdc: "0.01",
        txSig: "tx2",
      }),
    ]);
    expect(rows).toEqual([
      { verdict: "Skilled", naive: { usdc: 0.01, n: 1 }, skeptic: { usdc: 0.01, n: 1 } },
      { verdict: "No edge yet", naive: { usdc: 0.01, n: 1 }, skeptic: { usdc: 0, n: 0 } },
      { verdict: "Too early", naive: { usdc: 0.01, n: 1 }, skeptic: { usdc: 0, n: 0 } },
    ]);
  });

  it("keeps the Skilled row even when nobody was Skilled, so the two buyers can be compared", () => {
    const rows = spendByVerdict([
      decision({}),
      skeptic({ decision: "refused", reason: "Worse than luck: beats 4 of 1,000 monkeys" }),
    ]);
    expect(rows[0]).toEqual({
      verdict: "Skilled",
      naive: { usdc: 0, n: 0 },
      skeptic: { usdc: 0, n: 0 },
    });
    expect(rows[1]?.verdict).toBe("Worse than luck");
  });

  it("counts only payments that went through, and says when the skeptic never looked", () => {
    const rows = spendByVerdict([
      decision({ decision: "failed", amountUsdc: null }),
      decision({ t: T + 3600 }),
    ]);
    expect(rows).toEqual([
      { verdict: "Skilled", naive: { usdc: 0, n: 0 }, skeptic: { usdc: 0, n: 0 } },
      { verdict: "Not checked", naive: { usdc: 0.01, n: 1 }, skeptic: { usdc: 0, n: 0 } },
    ]);
  });

  it("adds cents without floating-point dust", () => {
    const many = Array.from({ length: 7 }, (_, i) => decision({ t: T + i * 3600 }));
    expect(spendByVerdict(many)[1]?.naive.usdc).toBe(0.07);
  });
});
