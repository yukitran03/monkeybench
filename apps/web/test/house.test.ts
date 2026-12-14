import { describe, expect, it } from "vitest";
import { HOUSE_WALLETS } from "../src/lib/house";

describe("HOUSE_WALLETS", () => {
  it("marks every team Monkeybench runs itself, so none of them counts as an outside team", () => {
    for (const wallet of [
      "AbK1gRyULBhHWGzHmgHfkBYLiSKo9dhN9dpnWpnWhq1W", // mb-flow+mem
      "31fcgaZmcZZ3eSY3Ad853X3HmpLy1ozdzRLsRw6VGnTV", // example-momentum
      "GqUWh5GNs6BxJ4eGgf1Q53ZGqwKCem3SwRiHYH3exVR", // smoke-a
      "7vZhutYwCLdcWHK2RcJQfG8f73WaFNirH3AnpaEpVyWi", // smoke-b
      "DJ6ADg52wCRvDjNHJjBBHP5YTdJ83ji6XjP4j7zEUCT5", // Dip Buyer
      "DAfEPaQAGYPu1JaqQm9xANH7ZZYDqVhvU19rnj73aWuZ", // Volume Hunter
    ])
      expect(HOUSE_WALLETS.has(wallet)).toBe(true);
    expect(HOUSE_WALLETS.size).toBe(11);
  });
});
