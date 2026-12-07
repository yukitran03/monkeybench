import type { CallRow } from "./config-hash";
import { canonicalJson, sha256Hex } from "./hash";
import { merkleRoot } from "./merkle";
import type { UniverseEntry } from "./universe";

export interface BatchInput {
  t: number;
  universe: readonly UniverseEntry[];
  snapshotRoot: string;
  calls: readonly CallRow[];
  lessonSetHashes: Record<string, string>;
  configHash: string;
  periodId: number;
}

export interface BuiltBatch {
  json: string;
  hash: string;
  callsRoot: string;
  callCount: number;
}

/** Merkle leaf of one call: its variant, token, probability and reason, as canonical JSON. */
export function callLeaf(call: Pick<CallRow, "variant" | "token" | "p" | "reason">): string {
  return sha256Hex(
    canonicalJson({ variant: call.variant, token: call.token, p: call.p, reason: call.reason }),
  );
}

/** Calls in the order their leaves enter the tree: by variant, then token. */
export function sortCalls<T extends Pick<CallRow, "variant" | "token">>(calls: readonly T[]): T[] {
  return [...calls].sort((a, b) =>
    a.variant === b.variant ? (a.token < b.token ? -1 : 1) : a.variant < b.variant ? -1 : 1,
  );
}

/**
 * The public record committed before T. It seals the calls by Merkle root and count without
 * revealing them; the calls themselves are published at settle and must hash to `callsRoot`.
 */
export function buildBatch(input: BatchInput): BuiltBatch {
  const sorted = sortCalls(input.calls);
  const callsRoot = merkleRoot(sorted.map(callLeaf));
  const json = canonicalJson({
    v: 1,
    t: input.t,
    periodId: input.periodId,
    configHash: input.configHash,
    universe: input.universe.map((e) => ({ token: e.token, pool: e.pool, c: e.c })),
    snapshotRoot: input.snapshotRoot,
    lessonSetHashes: input.lessonSetHashes,
    variants: [...new Set(sorted.map((c) => c.variant))],
    callCount: sorted.length,
    callsRoot,
  });
  return { json, hash: sha256Hex(json), callsRoot, callCount: sorted.length };
}

/** The memo written to Solana for a batch. */
export function batchMemo(t: number, hash: string): string {
  return `mb1:batch:${t}:${hash}`;
}
