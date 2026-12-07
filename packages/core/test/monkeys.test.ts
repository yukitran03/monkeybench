import { describe, expect, it } from "vitest";
import { meanBrier, monkeyCumulativeBriers, permute, sha256Hex } from "../src/index";

const ten = Array.from({ length: 10 }, (_, i) => i);

describe("permute", () => {
  it("returns a permutation of the input", () => {
    const out = permute(ten, sha256Hex("seed-1"));
    expect([...out].sort((a, b) => a - b)).toEqual(ten);
  });

  it("is deterministic for a seed and differs between seeds", () => {
    expect(permute(ten, sha256Hex("seed-1"))).toEqual(permute(ten, sha256Hex("seed-1")));
    expect(permute(ten, sha256Hex("seed-1"))).not.toEqual(permute(ten, sha256Hex("seed-2")));
  });
});

describe("monkeyCumulativeBriers", () => {
  it("returns one Brier per monkey", () => {
    const batches = [
      {
        memoSig: "sig-a",
        calls: [
          { p: 0.9, y: 1 as const },
          { p: 0.2, y: 0 as const },
        ],
      },
    ];
    expect(monkeyCumulativeBriers(batches, 50)).toHaveLength(50);
  });

  it("matches the variant exactly when every p in each batch is the same", () => {
    const calls = [0, 1, 1, 0, 1].map((y) => ({ p: 0.6, y: y as 0 | 1 }));
    const briers = monkeyCumulativeBriers([{ memoSig: "sig-b", calls }], 20);
    for (const b of briers) expect(b).toBeCloseTo(meanBrier(calls), 12);
  });

  it("is deterministic", () => {
    const batches = [
      { memoSig: "sig-c", calls: ten.map((i) => ({ p: i / 10, y: (i % 2) as 0 | 1 })) },
    ];
    expect(monkeyCumulativeBriers(batches, 30)).toEqual(monkeyCumulativeBriers(batches, 30));
  });
});
