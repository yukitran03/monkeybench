import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrierDemo } from "../src/components/method/figures";

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("BrierDemo", () => {
  const html = renderToStaticMarkup(h(BrierDemo));

  it("shows the sum and its score for the starting call: 70%, and it went up", () => {
    expect(text(html)).toContain("(0.70 − 1)²");
    expect(text(html)).toContain("0.090");
    expect(text(html)).toContain("Better than a coin flip");
  });

  it("keys the three readings in a list of their own, so their labels never run together", () => {
    const items = [...html.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((m) => text(m[1]!));
    expect(items).toEqual([
      "0 Perfect: sure and right",
      "0.25 A coin flip: 50% on every call",
      "1 Sure and wrong",
    ]);
  });
});
