import { describe, expect, it } from "vitest";
import { validateMemo } from "../src/solana";

describe("validateMemo", () => {
  it("accepts a batch memo", () => {
    expect(() => validateMemo(`mb1:batch:1796623200:${"ab".repeat(32)}`)).not.toThrow();
  });

  it("rejects non-ASCII text and memos over 200 bytes", () => {
    expect(() => validateMemo("mb1:é")).toThrow(/ASCII/);
    expect(() => validateMemo("x".repeat(201))).toThrow(/200/);
    expect(() => validateMemo("")).toThrow();
  });
});
