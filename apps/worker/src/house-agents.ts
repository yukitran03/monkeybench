import { createHash } from "node:crypto";
import { VARIANTS } from "@monkeybench/core";
import {
  createKeyPairSignerFromPrivateKeyBytes,
  getBase58Encoder,
  type KeyPairSigner,
} from "@solana/kit";

/** The teams the worker runs: each house variant, and the published example agent. */
export const EXAMPLE_TEAM = "example-momentum";

/** Every team the worker enters each hour. */
export const ARENA_TEAMS: readonly string[] = [...VARIANTS, EXAMPLE_TEAM];

/** A team's on-chain name: `mb-<variant>` for the house variants; the example keeps its own. */
export function teamName(team: string): string {
  return team === EXAMPLE_TEAM ? team : `mb-${team}`;
}

/**
 * A team's wallet, derived from the committer's secret so no new secret has to be kept:
 * the ed25519 seed is sha256("mb1:house-agent:v1:" + team ‖ committer secret bytes).
 */
export async function deriveHouseAgent(
  committerSecret: string,
  team: string,
): Promise<KeyPairSigner> {
  const seed = createHash("sha256")
    .update(`mb1:house-agent:v1:${team}`)
    .update(Buffer.from(getBase58Encoder().encode(committerSecret)))
    .digest();
  return createKeyPairSignerFromPrivateKeyBytes(new Uint8Array(seed));
}
