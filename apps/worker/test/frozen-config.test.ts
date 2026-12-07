import { configHash } from "@monkeybench/core";
import { describe, expect, it } from "vitest";
import { frozenConfig } from "../src/frozen-config";

describe("frozenConfig", () => {
  it("names the model, every prompt and all seven endpoint templates", () => {
    const cfg = frozenConfig();
    expect(cfg.model).toBe("claude-haiku-5-5");
    expect(Object.keys(cfg.prompts).sort()).toEqual([
      "flow",
      "lesson",
      "lessonsNote",
      "momentum",
      "safety",
      "system",
    ]);
    expect(cfg.endpoints).toHaveLength(7);
    expect(cfg.endpoints[0]).toBe("/onchain/networks/solana/pools/{pool}");
  });

  it("hashes to the same value every time", () => {
    expect(configHash(frozenConfig())).toBe(configHash(frozenConfig()));
  });
});
