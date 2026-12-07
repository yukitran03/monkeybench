import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { merkleProof, merkleRoot, sha256Hex, verifyMerkleProof } from "../src/index";

const leaves = ["a", "b", "c", "d", "e"].map((x) => sha256Hex(x));

function flipFirstHexChar(hex: string): string {
  return (hex[0] === "0" ? "1" : "0") + hex.slice(1);
}

describe("merkleRoot", () => {
  it("throws on an empty list", () => {
    expect(() => merkleRoot([])).toThrow();
  });

  it("hashes a single leaf with the 0x00 leaf prefix", () => {
    const leaf = leaves[0]!;
    const expected = createHash("sha256")
      .update(Buffer.concat([Buffer.from([0]), Buffer.from(leaf, "hex")]))
      .digest("hex");
    expect(merkleRoot([leaf])).toBe(expected);
  });

  it("changes when any one of five leaves changes", () => {
    const root = merkleRoot(leaves);
    for (let i = 0; i < leaves.length; i++) {
      const changed = [...leaves];
      changed[i] = flipFirstHexChar(changed[i]!);
      expect(merkleRoot(changed)).not.toBe(root);
    }
  });

  it("depends on leaf order", () => {
    expect(merkleRoot([leaves[1]!, leaves[0]!])).not.toBe(merkleRoot([leaves[0]!, leaves[1]!]));
  });
});

describe("merkleProof", () => {
  it("verifies every leaf of a five-leaf tree and rejects a tampered leaf", () => {
    const root = merkleRoot(leaves);
    leaves.forEach((leaf, i) => {
      const proof = merkleProof(leaves, i);
      expect(verifyMerkleProof(leaf, proof, root)).toBe(true);
      expect(verifyMerkleProof(flipFirstHexChar(leaf), proof, root)).toBe(false);
    });
  });
});
