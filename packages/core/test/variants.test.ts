import { describe, expect, it } from "vitest";
import { ANALYSTS, parseVariant, twinOf, VARIANTS } from "../src/index";

describe("variants", () => {
  it("lists a memory and a memory-off variant for each analyst", () => {
    expect(ANALYSTS).toEqual(["flow", "safety", "momentum"]);
    expect(VARIANTS).toEqual([
      "flow+mem",
      "flow-mem",
      "safety+mem",
      "safety-mem",
      "momentum+mem",
      "momentum-mem",
    ]);
  });

  it("parses a variant into its analyst and memory flag", () => {
    expect(parseVariant("safety-mem")).toEqual({ analyst: "safety", memory: false });
    expect(parseVariant("momentum+mem")).toEqual({ analyst: "momentum", memory: true });
  });

  it("names each variant's twin", () => {
    expect(twinOf("flow+mem")).toBe("flow-mem");
    expect(twinOf("flow-mem")).toBe("flow+mem");
  });
});
