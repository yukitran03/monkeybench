import { describe, expect, it } from "vitest";
import type { AgentRow } from "../src/lib/arena";
import { deckStart, toDeckTeam } from "../src/lib/deck";
import { verdict } from "../src/lib/verdict";

function row(over: Partial<AgentRow> = {}): AgentRow {
  const base = {
    name: "mb-momentum-mem",
    wallet: "WalletA11111111111111111111111111111111111",
    entrant: "EntrantA1111111111111111111111111111111111",
    house: true,
    hours: 104,
    calls: 600,
    missedHours: 0,
    brier: 0.2312,
    percentile: 0.852,
    monkeysWorse: 850,
    coverage: 1,
    firstT: 0,
    lastT: 0,
    pile: null,
  };
  const r = { ...base, ...over };
  return {
    ...r,
    verdict: verdict({ hours: r.hours, percentile: r.percentile, missedHours: r.missedHours }),
  } as AgentRow;
}

const CARD = "Card1111111111111111111111111111111111111111";

describe("toDeckTeam", () => {
  it("carries the counts, the rounded share, the plain words and a link to the scorecard", () => {
    const t = toDeckTeam(row(), 1, CARD);
    expect(t.rank).toBe(1);
    expect(t.title).toBe("Trend Reader");
    expect(t.beaten).toBe(852);
    expect(t.counts).toEqual({ beaten: 850, tied: 4, lost: 146 });
    expect(t.brier).toBe("0.2312");
    expect(t.tag).toBe("AI · no memory");
    expect(t.verdictKind).toBe("luck");
    expect(t.verdictLabel).toBe("No edge yet");
    expect(t.plain.headline).toBe("Not proven yet.");
    expect(t.scorecardUrl).toBe(`https://explorer.solana.com/address/${CARD}?cluster=devnet`);
  });

  it("shows a team with no scored call as grey, with no number", () => {
    const t = toDeckTeam(
      row({ hours: 0, calls: 0, percentile: null, brier: null, monkeysWorse: 0 }),
      9,
      CARD,
    );
    expect(t.counts).toBeNull();
    expect(t.beaten).toBeNull();
    expect(t.brier).toBe("—");
    expect(t.plain.headline).toBe("Too early to tell.");
  });
});

describe("toDeckTeam near the bar", () => {
  it("prints a half monkey instead of rounding 989.5 up to the 990 that Skilled needs", () => {
    const t = toDeckTeam(row({ percentile: 0.9895, monkeysWorse: 989 }), 1, CARD);
    expect(t.verdictKind).toBe("luck");
    expect(t.beaten).toBe(989.5);
    expect(t.beatenText).toBe("989.5");
    expect(t.plain.body).toContain("989.5 of its 1,000 monkeys");
    expect(t.plain.body).not.toContain("990 of");
  });

  it("prints whole counts without a decimal", () => {
    expect(toDeckTeam(row(), 1, CARD).beatenText).toBe("852");
  });
});

describe("deckStart", () => {
  const teams = [{ wallet: "A" }, { wallet: "B" }, { wallet: "C" }];

  it("opens on the team in ?team=, else on the best team", () => {
    expect(deckStart(teams, "B")).toBe(1);
    expect(deckStart(teams, "nobody")).toBe(0);
    expect(deckStart(teams, undefined)).toBe(0);
    expect(deckStart(teams, ["C", "A"])).toBe(2);
  });
});
