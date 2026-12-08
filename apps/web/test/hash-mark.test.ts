import { describe, expect, it } from "vitest";
import { hashCells } from "../src/components/hash-mark";

const A = "98b0" + "1".repeat(56) + "99a9";
const B = "07c3" + "e".repeat(56) + "41f2";

describe("hashCells", () => {
  it("draws a 5×5 mark mirrored left to right, the same for the same hash", () => {
    const cells = hashCells(A);
    expect(cells).toHaveLength(25);
    for (let row = 0; row < 5; row++)
      for (let col = 0; col < 2; col++) expect(cells[row * 5 + col]).toBe(cells[row * 5 + 4 - col]);
    expect(hashCells(A)).toEqual(cells);
  });

  it("differs between hashes, so each sealed hour has its own mark", () => {
    expect(hashCells(B)).not.toEqual(hashCells(A));
  });
});
