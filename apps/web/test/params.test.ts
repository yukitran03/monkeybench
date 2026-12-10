import { describe, expect, it } from "vitest";
import { parseVariantParam } from "../src/lib/analysts";
import { pinX } from "../src/lib/galton";
import { initialHour } from "../src/lib/verify";
import { walletParam } from "../src/lib/arena-data";

describe("parseVariantParam", () => {
  it("accepts encoded and plain variants and rejects anything else without throwing", () => {
    expect(parseVariantParam("flow%2Bmem")).toBe("flow+mem");
    expect(parseVariantParam("safety-mem")).toBe("safety-mem");
    expect(parseVariantParam("%E0%A4%A")).toBeNull();
    expect(parseVariantParam("nope")).toBeNull();
  });
});

describe("initialHour", () => {
  const hours = [
    { t: 7200, label: "b", status: "sealed" },
    { t: 3600, label: "a", status: "settled" },
  ];

  it("opens the asked hour when it can be verified", () => {
    expect(initialHour("7200", hours)).toEqual({ t: 7200, notice: null });
  });

  it("says so when the asked hour can't be verified, instead of silently switching", () => {
    expect(initialHour("10800", hours)).toEqual({
      t: 3600,
      notice:
        "That hour has no seal among the last 168 hours, so the newest settled hour is shown.",
    });
  });

  it("opens the newest settled hour when none was asked", () => {
    expect(initialHour(undefined, hours)).toEqual({ t: 3600, notice: null });
  });
});

describe("pinX", () => {
  it("places a pin on the chart and keeps one outside the range at the edge", () => {
    const range = { min: 0.2, max: 0.3 };
    expect(pinX(0.25, range, 120)).toBeCloseTo(60, 9);
    expect(pinX(0.1, range, 120)).toBe(10);
    expect(pinX(0.9, range, 120)).toBe(110);
  });
});

describe("walletParam", () => {
  it("accepts a Solana address and nothing else, before any RPC is asked", () => {
    expect(walletParam("5Vp6uyDgUo37a1GzJGt9axkExgZ9P45nr7wHFwWbYErA")).toBe(
      "5Vp6uyDgUo37a1GzJGt9axkExgZ9P45nr7wHFwWbYErA",
    );
    for (const raw of [
      "nope",
      "",
      "0OIl".repeat(11),
      "5Vp6uyDgUo37a1GzJGt9axkExgZ9P45nr7wHFwWbYErA1",
    ])
      expect(walletParam(raw)).toBeNull();
  });
});
