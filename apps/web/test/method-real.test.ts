import { entryCommitment, monkeySeed, scoreHour } from "@monkeybench/chain";
import { address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { methodHour } from "../src/lib/method-real";

const facts = {
  t: 1796868000,
  team: "mb-flow+mem",
  entrant: "CqTS64UypBNbC149Z6k4LwojctMsdsxZNF9MKmvzP482",
  ps: [7200, 1500, 5000, 3100, 6400],
  saltHex: "ab".repeat(32),
  symbols: ["KOI", "ZAP", "VOID", "FERN", "GLOW"],
  entry: [1.0, 2.0, 0, 0.5, 3.0],
  exit: [1.05, 1.9, 0, 0.49, 3.2],
  upMask: 0b10001,
  voidMask: 0b00100,
};

describe("methodHour", () => {
  const hour = methodHour(facts);
  const seedHex = monkeySeed({
    t: facts.t,
    entry: facts.entry,
    exit: facts.exit,
    voidMask: facts.voidMask,
  });
  const score = scoreHour({
    ps: facts.ps,
    upMask: facts.upMask,
    voidMask: facts.voidMask,
    seedHex,
  });

  it("seals exactly what the team sealed on chain", () => {
    expect(hour.seal.commitment).toBe(
      entryCommitment({
        t: facts.t,
        entrant: address(facts.entrant),
        ps: facts.ps,
        saltHex: facts.saltHex,
      }),
    );
    expect(hour.seal.ps).toEqual(facts.ps);
  });

  it("drops the void token from the shuffle but keeps the scored ones in round order", () => {
    expect(hour.shuffle.tokens).toEqual([
      { symbol: "KOI", y: 1 },
      { symbol: "ZAP", y: 0 },
      { symbol: "FERN", y: 0 },
      { symbol: "GLOW", y: 1 },
    ]);
    expect(hour.shuffle.team).toEqual([0.72, 0.15, 0.31, 0.64]);
  });

  it("uses the program's own monkeys: totals, the first shuffles and the count beaten", () => {
    expect(hour.shuffle.teamTotal).toBeCloseTo(Number(score.brier) / 1e8);
    hour.shuffle.shuffles.forEach((s, m) =>
      expect(s.total).toBeCloseTo(Number(score.monkeyHour[m]) / 1e8),
    );
    const worse = score.monkeyHour.filter((m) => m > score.brier).length;
    const tied = score.monkeyHour.filter((m) => m === score.brier).length;
    expect(hour.beaten).toBe(worse + tied / 2);
    expect(hour.shuffle.histogram.reduce((n, h) => n + h.count, 0)).toBe(1000);
  });

  it("gathers the monkeys into at most 15 columns when their totals are many", () => {
    const ten = methodHour({
      ...facts,
      ps: [7200, 1500, 5000, 3100, 6400, 900, 8800, 4400, 2600, 5900],
      symbols: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"],
      entry: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      exit: [1.1, 1.9, 3.3, 3.9, 5.4, 5.9, 7.7, 7.9, 9.1, 10.9],
      upMask: 0b1001010101,
      voidMask: 0,
    });
    expect(ten.shuffle.histogram.length).toBeLessThanOrEqual(15);
    expect(ten.shuffle.histogram.reduce((n, h) => n + h.count, 0)).toBe(1000);
  });
});
