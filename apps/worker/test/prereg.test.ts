import { sha256Hex } from "@monkeybench/core";
import { describe, expect, it } from "vitest";
import { firstOfficialT, preregHash } from "../src/prereg";

describe("preregHash", () => {
  it("hashes only the text above the Anchored at heading", () => {
    const rules = "# Rules\n\nscore it\n\n";
    expect(preregHash(`${rules}## Anchored at\n\nsig 1\n`)).toBe(sha256Hex(rules));
    expect(preregHash(`${rules}## Anchored at\n\nsig 2\n`)).toBe(sha256Hex(rules));
  });

  it("refuses a file without the heading", () => {
    expect(() => preregHash("# Rules\n")).toThrow(/Anchored at/);
  });
});

describe("firstOfficialT", () => {
  const H = 1_796_623_200;
  it("is the next hour when its pipeline has not started", () => {
    expect(firstOfficialT(H - 20 * 60)).toBe(H);
  });

  it("skips to the hour after when the next one has already started", () => {
    expect(firstOfficialT(H - 10 * 60)).toBe(H + 3600);
  });
});
