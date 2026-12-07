import { createHash } from "node:crypto";

/** One step of a Merkle proof: the sibling hash and whether it sits on the left. */
export interface ProofStep {
  sibling: string;
  left: boolean;
}

const LEAF_PREFIX = Buffer.from([0]);
const NODE_PREFIX = Buffer.from([1]);

function hexToBytes(hex: string): Buffer {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex))
    throw new Error("merkle: leaf must be non-empty even-length hex");
  return Buffer.from(hex, "hex");
}

function hashLeaf(leafHex: string): string {
  return createHash("sha256")
    .update(Buffer.concat([LEAF_PREFIX, hexToBytes(leafHex)]))
    .digest("hex");
}

function hashNode(leftHex: string, rightHex: string): string {
  return createHash("sha256")
    .update(Buffer.concat([NODE_PREFIX, Buffer.from(leftHex, "hex"), Buffer.from(rightHex, "hex")]))
    .digest("hex");
}

/** Builds every level, leaves first. An odd node is promoted unchanged, never duplicated. */
function levels(leavesHex: string[]): string[][] {
  if (leavesHex.length === 0) throw new Error("merkle: no leaves");
  const all: string[][] = [leavesHex.map(hashLeaf)];
  let level = all[0]!;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const right = level[i + 1];
      next.push(right === undefined ? level[i]! : hashNode(level[i]!, right));
    }
    all.push(next);
    level = next;
  }
  return all;
}

/**
 * Merkle root over ordered leaves (hex). Leaf = sha256(0x00 ‖ leaf), node = sha256(0x01 ‖ left ‖ right).
 * @throws on an empty list or a leaf that is not hex.
 */
export function merkleRoot(leavesHex: string[]): string {
  const all = levels(leavesHex);
  return all[all.length - 1]![0]!;
}

/** Proof that leaf `index` is in the tree built from `leavesHex`. */
export function merkleProof(leavesHex: string[], index: number): ProofStep[] {
  if (!Number.isInteger(index) || index < 0 || index >= leavesHex.length) {
    throw new Error(`merkle: index ${index} out of range`);
  }
  const proof: ProofStep[] = [];
  let i = index;
  for (const level of levels(leavesHex).slice(0, -1)) {
    const siblingIndex = i % 2 === 0 ? i + 1 : i - 1;
    const sibling = level[siblingIndex];
    if (sibling !== undefined) proof.push({ sibling, left: siblingIndex < i });
    i = Math.floor(i / 2);
  }
  return proof;
}

/** True when `leafHex` with `proof` hashes up to `rootHex`. */
export function verifyMerkleProof(leafHex: string, proof: ProofStep[], rootHex: string): boolean {
  let hash = hashLeaf(leafHex);
  for (const step of proof)
    hash = step.left ? hashNode(step.sibling, hash) : hashNode(hash, step.sibling);
  return hash === rootHex.toLowerCase();
}
