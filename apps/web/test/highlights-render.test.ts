import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Podium } from "../src/components/podium";
import { Receipt } from "../src/components/receipt";
import { PnlNotProof } from "../src/components/pnl-not-proof";
import { StatsBand } from "../src/components/stats-band";
import type { AgentRow } from "../src/lib/arena";
import { barcodeBars } from "../src/lib/barcode";
import { landingStats } from "../src/lib/landing-stats";
import { verdict } from "../src/lib/verdict";

const CODE = "Fp1sZ8b6xYQqCqGRk9n3a7GJr4u2WvXyZdT5mNcLhE9P";

function row(name: string, wallet: string, hours: number, percentile: number): AgentRow {
  return {
    name,
    wallet,
    entrant: `E${wallet}`,
    house: true,
    hours,
    calls: hours * 10,
    missedHours: 0,
    brier: 0.2,
    percentile,
    monkeysWorse: 0,
    coverage: 1,
    firstT: 0,
    lastT: 0,
    verdict: verdict({ hours, percentile, missedHours: 0 }),
    pile: null,
  };
}

describe("Receipt", () => {
  it("prints its code under a barcode drawn from it, with the body and the stub", () => {
    const html = renderToStaticMarkup(
      h(Receipt, { eyebrow: "Scorecard", code: CODE, stub: "stub text", children: "body text" }),
    );
    expect(html.match(/<rect /g)).toHaveLength(barcodeBars(CODE).bars.length);
    expect(html).toContain(CODE);
    expect(html).toContain("body text");
    expect(html).toContain("stub text");
  });
});

describe("Podium", () => {
  it("frames each of the top three as a specimen, tagged with its place and hours", () => {
    const html = renderToStaticMarkup(
      h(Podium, {
        rows: [
          row("mb-momentum-mem", "W1", 103, 0.887),
          row("mb-safety+mem", "W2", 102, 0.616),
          row("Volume Hunter", "W3", 2, 0.5),
        ],
      }),
    );
    expect(html.match(/specimen-corner/g)).toHaveLength(12);
    expect(html).toContain("No.1 · 103h on chain");
    expect(html).toContain("Trend Reader (no memory)");
  });
});

describe("StatsBand", () => {
  it("shows every number with what it counts", () => {
    const stats = landingStats({
      hoursSettled: 104,
      teamHours: 714,
      payments: 650,
      spentUsdc: 6.5,
    });
    const html = renderToStaticMarkup(h(StatsBand, { stats }));
    for (const s of stats) {
      expect(html).toContain(`aria-label="${s.value}"`);
      expect(html).toContain(s.label.replace("$", "$"));
    }
  });
});

describe("PnlNotProof", () => {
  it("renders nothing without data", () => {
    expect(renderToStaticMarkup(h(PnlNotProof, { panel: null }))).toBe("");
  });

  it("shows each wallet's PnL with when it was read and CoinGecko's attribution", () => {
    const html = renderToStaticMarkup(
      h(PnlNotProof, {
        panel: {
          asOf: 1_797_256_800,
          rows: [
            {
              wallet: "FakeWa11et1111111111111111111111111111111111",
              pool: "p",
              realizedUsd: 20167.11,
              unrealizedUsd: -202.3,
              tokens: 276,
            },
          ],
        },
      }),
    );
    expect(html).toContain("PnL is not proof");
    expect(html).toContain("+$20,167");
    expect(html).toContain("−$202");
    expect(html).toContain("as of 2026-12-14 14:00 UTC");
    expect(html).toContain("https://www.coingecko.com/en/api");
  });
});
