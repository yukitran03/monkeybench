import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArenaDeck } from "../src/components/arena-deck";
import { GlobeLegend, MonkeyGlobe } from "../src/components/monkey-globe";
import type { DeckTeam } from "../src/lib/deck";

function team(over: Partial<DeckTeam>): DeckTeam {
  return {
    wallet: "W1",
    rank: 1,
    title: "Trend Reader",
    tag: "AI · no memory",
    house: true,
    verdictLabel: "No edge yet",
    verdictKind: "luck",
    plain: {
      headline: "Not proven yet.",
      body: "It beats 852 of its 1,000 monkeys.",
      tone: "wait",
    },
    counts: { beaten: 850, tied: 4, lost: 146 },
    beaten: 852,
    beatenText: "852",
    brier: "0.2312",
    hours: 104,
    missedHours: 0,
    scorecardUrl: "https://explorer.solana.com/address/C1?cluster=devnet",
    ...over,
  };
}

describe("ArenaDeck", () => {
  const teams = [
    team({}),
    team({
      wallet: "W2",
      rank: 2,
      title: "Dip Buyer",
      tag: "script · buys the dip",
      plain: { headline: "Too early to tell.", body: "9 of the 24.", tone: "wait" },
      counts: null,
      beaten: null,
      beatenText: "—",
    }),
  ];

  it("lists every team and opens on the chosen one, with its plain words and record link", () => {
    const html = renderToStaticMarkup(h(ArenaDeck, { teams, initial: 1 }));
    expect(html).toContain("Trend Reader");
    expect(html.match(/role="option"/g)?.length).toBe(2);
    expect(html).toMatch(/aria-selected="true"[^>]*>(?:(?!role="option").)*Dip Buyer/s);
    expect(html).toContain("Too early to tell.");
    expect(html).toContain('href="/agents/W2"');
    expect(html).toContain("every monkey stays grey");
  });

  it("announces the team shown in one short line, not the whole panel", () => {
    const html = renderToStaticMarkup(h(ArenaDeck, { teams, initial: 0 }));
    expect(html.match(/aria-live=/g)?.length).toBe(1);
    expect(html).toContain("Showing Trend Reader: No edge yet, beats 852 of 1,000 monkeys");
  });

  it("falls back to the best team when the start is out of range", () => {
    const html = renderToStaticMarkup(h(ArenaDeck, { teams, initial: 9 }));
    expect(html).toContain('href="/agents/W1"');
    const first = renderToStaticMarkup(h(ArenaDeck, { teams, initial: -3 }));
    expect(first).toContain('href="/agents/W1"');
  });
});

describe("MonkeyGlobe and GlobeLegend", () => {
  it("describes the picture in words for screen readers", () => {
    const html = renderToStaticMarkup(
      h(MonkeyGlobe, { counts: { beaten: 850, tied: 4, lost: 146 }, label: "Trend Reader" }),
    );
    expect(html).toContain('role="img"');
    expect(html).toContain("Trend Reader beats 852 of its 1,000 monkeys");
  });

  it("gives the counts behind each colour, and hides ties when there are none", () => {
    const html = renderToStaticMarkup(
      h(GlobeLegend, { counts: { beaten: 991, tied: 0, lost: 9 } }),
    );
    expect(html).toContain("991");
    expect(html).toContain("monkeys it beat");
    expect(html).toContain("monkeys that beat it");
    expect(html).not.toContain("tied");
  });
});
