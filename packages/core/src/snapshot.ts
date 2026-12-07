import { canonicalJson, sha256Hex } from "./hash";
import type { UniverseEntry } from "./universe";

/** What an analyst reads: flow (trades), safety (holders) or momentum (candles). */
export type InputKind = "flow" | "safety" | "momentum";

/** One sealed CoinGecko response, as it enters the snapshot Merkle tree. */
export interface SnapshotLeafInput {
  path: string;
  fetchedAt: number;
  bodySha256: string;
}

/** Merkle leaf of one response: sha256 of {path, fetchedAt, bodySha256} as canonical JSON. */
export function snapshotLeaf(s: SnapshotLeafInput): string {
  return sha256Hex(
    canonicalJson({ path: s.path, fetchedAt: s.fetchedAt, bodySha256: s.bodySha256 }),
  );
}

const BASE = "/onchain/networks/solana";

/** Every CoinGecko request made for one token in an hour, by the analyst that reads it. */
export function snapshotPaths(
  entry: Pick<UniverseEntry, "token" | "pool">,
): { kind: InputKind; path: string }[] {
  const { token, pool } = entry;
  return [
    { kind: "flow", path: `${BASE}/pools/${pool}` },
    { kind: "flow", path: `${BASE}/pools/${pool}/trades` },
    { kind: "flow", path: `${BASE}/tokens/${token}/top_traders` },
    { kind: "safety", path: `${BASE}/tokens/${token}/info` },
    { kind: "safety", path: `${BASE}/tokens/${token}/top_holders` },
    { kind: "momentum", path: `${BASE}/pools/${pool}/ohlcv/minute?aggregate=1&limit=120` },
    { kind: "momentum", path: `${BASE}/pools/${pool}/ohlcv/hour?aggregate=1&limit=48` },
  ];
}
