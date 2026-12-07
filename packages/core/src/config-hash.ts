import { canonicalJson, sha256Hex } from "./hash";

/** Everything that changes what the analysts see or how their calls are scored. */
export interface FrozenConfig {
  model: string;
  prompts: Record<string, string>;
  universeRules: string;
  costFormula: string;
  endpoints: string[];
}

/** Hash of the frozen configuration. A new value opens a new scoring period. */
export function configHash(cfg: FrozenConfig): string {
  return sha256Hex(canonicalJson(cfg));
}

/** One analyst variant's probability call on one token. */
export interface CallRow {
  variant: string;
  analyst: "flow" | "safety" | "momentum";
  memory: boolean;
  token: string;
  p: number;
  reason: string;
}
