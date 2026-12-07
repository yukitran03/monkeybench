import { describe, expect, it } from "vitest";
import { buildRequest, parseVariant, VARIANTS } from "../src/analyst-request";

const tokens = [
  { token: "tokA", symbol: "AAA", c: 0.009, features: { ret_60m: 0.1 } },
  { token: "tokB", symbol: "BBB", c: 0.012, features: { ret_60m: -0.05 } },
];

describe("VARIANTS", () => {
  it("has a memory and a memory-off variant for each of the three analysts", () => {
    expect(VARIANTS).toEqual([
      "flow+mem",
      "flow-mem",
      "safety+mem",
      "safety-mem",
      "momentum+mem",
      "momentum-mem",
    ]);
    expect(parseVariant("safety-mem")).toEqual({ analyst: "safety", memory: false });
    expect(parseVariant("momentum+mem")).toEqual({ analyst: "momentum", memory: true });
  });
});

describe("buildRequest", () => {
  it("never shows lessons to a memory-off variant", () => {
    const req = buildRequest("flow-mem", 1_796_623_200, tokens, ["thin pools fade after spikes"]);
    expect(req.system + req.user).not.toContain("thin pools fade");
  });

  it("shows lessons to the memory variant", () => {
    const req = buildRequest("flow+mem", 1_796_623_200, tokens, ["thin pools fade after spikes"]);
    expect(req.user).toContain("thin pools fade after spikes");
  });

  it("is byte-identical for both variants when there are no lessons", () => {
    expect(buildRequest("momentum+mem", 1_796_623_200, tokens, [])).toEqual(
      buildRequest("momentum-mem", 1_796_623_200, tokens, ["ignored"]),
    );
  });

  it("lists the tokens in order with their cost thresholds", () => {
    const user = JSON.parse(buildRequest("safety+mem", 1_796_623_200, tokens, []).user) as {
      task: string;
      tokens: { token: string; c: number }[];
    };
    expect(user.task).toBe("calls");
    expect(user.tokens.map((t) => [t.token, t.c])).toEqual([
      ["tokA", 0.009],
      ["tokB", 0.012],
    ]);
  });
});
