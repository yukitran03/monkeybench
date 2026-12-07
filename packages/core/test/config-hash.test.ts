import { describe, expect, it } from "vitest";
import { configHash } from "../src/index";

const base = {
  model: "claude-haiku-5-5",
  prompts: { flow: "Flow prompt", safety: "Safety prompt" },
  universeRules: "reserve>=50000",
  costFormula: "max(0.005, 0.005 + 400/R)",
  endpoints: ["/a", "/b"],
};

describe("configHash", () => {
  it("is stable for the same config, whatever the key order", () => {
    const reordered = {
      endpoints: ["/a", "/b"],
      costFormula: base.costFormula,
      universeRules: base.universeRules,
      prompts: { safety: "Safety prompt", flow: "Flow prompt" },
      model: base.model,
    };
    expect(configHash(reordered)).toBe(configHash(base));
  });

  it("changes when one prompt character changes", () => {
    expect(configHash({ ...base, prompts: { ...base.prompts, flow: "Flow prompt." } })).not.toBe(
      configHash(base),
    );
  });

  it("changes when the model changes", () => {
    expect(configHash({ ...base, model: "claude-sonnet-5-5" })).not.toBe(configHash(base));
  });
});
