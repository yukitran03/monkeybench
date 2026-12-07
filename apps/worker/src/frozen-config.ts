import { canonicalJson, snapshotPaths, UNIVERSE_RULES, type FrozenConfig } from "@monkeybench/core";
import { promptTexts } from "./analyst-request";
import { MODEL } from "./llm";
import { LESSON_PROMPT } from "./steps/lessons";

/**
 * Everything that decides what the analysts see and how they are scored. Its hash goes into every
 * batch; a change opens a new scoring period.
 */
export function frozenConfig(): FrozenConfig {
  return {
    model: MODEL,
    prompts: { ...promptTexts(), lesson: LESSON_PROMPT },
    universeRules: canonicalJson({
      ...UNIVERSE_RULES,
      minTokens: 3,
      source: "trending_pools pages 1-2, one pool per token, SOL/USDC/USDT excluded",
      safety:
        "mint and freeze authority 'no' or unknown; is_honeypot not 'yes'; launchpad completed or none",
    }),
    costFormula:
      "c = max(0.005, 2*0.0025 + 2*(2*100/reserve_usd)); y = 1 iff close(T+60m)/close(T) - 1 > c; " +
      "prices carry forward up to 300 s; void if entry or exit missing or >= 10 of 61 minutes have no candle",
    endpoints: snapshotPaths({ token: "{token}", pool: "{pool}" }).map((p) => p.path),
  };
}
