import { getBase58Decoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { deriveBuyer, deriveHouseAgent, teamName } from "../src/house-agents";
import { sealFilters } from "../src/solana";

// A fake 64-byte secret, never a real key.
const SECRET = getBase58Decoder().decode(new Uint8Array(64).fill(9));

describe("house agents", () => {
  it("derive a stable wallet per team and different wallets for different teams", async () => {
    const a = await deriveHouseAgent(SECRET, "flow+mem");
    const again = await deriveHouseAgent(SECRET, "flow+mem");
    const b = await deriveHouseAgent(SECRET, "flow-mem");
    expect(a.address).toBe(again.address);
    expect(a.address).not.toBe(b.address);
  });

  it("derive buyer wallets apart from team wallets and from each other", async () => {
    const skeptic = await deriveBuyer(SECRET, "skeptic");
    const naive = await deriveBuyer(SECRET, "naive");
    expect((await deriveBuyer(SECRET, "skeptic")).address).toBe(skeptic.address);
    expect(skeptic.address).not.toBe(naive.address);
    // A team named like a buyer still gets a different wallet: the prefixes differ.
    expect((await deriveHouseAgent(SECRET, "skeptic")).address).not.toBe(skeptic.address);
  });

  it("are named mb-<variant>, and the example team keeps its own name", () => {
    expect(teamName("flow+mem")).toBe("mb-flow+mem");
    expect(teamName("example-momentum")).toBe("example-momentum");
    expect(teamName("smoke-a")).toBe("smoke-a");
  });
});

describe("sealFilters", () => {
  it("select Seal accounts of one hour: size 129, the discriminator, and t at offset 72", () => {
    const t = 1_796_623_200;
    const tBytes = new Uint8Array(8);
    new DataView(tBytes.buffer).setBigInt64(0, BigInt(t), true);
    expect(sealFilters(t)).toEqual([
      { dataSize: 129n },
      {
        memcmp: {
          offset: 0n,
          bytes: getBase58Decoder().decode(new Uint8Array([162, 149, 250, 10, 100, 125, 36, 168])),
          encoding: "base58",
        },
      },
      { memcmp: { offset: 72n, bytes: getBase58Decoder().decode(tBytes), encoding: "base58" } },
    ]);
  });
});
