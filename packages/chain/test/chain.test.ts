import { readFileSync } from "node:fs";
import { AccountRole, address, createNoopSigner, getAddressEncoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  ADMIN,
  PROGRAM_ID,
  decodeEntrant,
  decodePeriod,
  decodeProgramData,
  decodeSeal,
  decodeSettlement,
  entrantPda,
  openPeriodIx,
  periodPda,
  registerEntrantIx,
  sealIx,
  sealPda,
  settleIx,
  settlementPda,
} from "../src";

interface IdlAccount {
  name: string;
  writable?: boolean;
  signer?: boolean;
  pda?: { seeds: { kind: string; value?: number[] }[] };
}
const idl = JSON.parse(
  readFileSync(new URL("../../../programs/idl/monkeybench.json", import.meta.url), "utf8"),
) as {
  address: string;
  instructions: { name: string; discriminator: number[]; accounts: IdlAccount[] }[];
  accounts: { name: string; discriminator: number[] }[];
};
const ixDisc = (name: string) => idl.instructions.find((i) => i.name === name)!.discriminator;
const accDisc = (name: string) => idl.accounts.find((a) => a.name === name)!.discriminator;
const idlAccounts = (name: string) => idl.instructions.find((i) => i.name === name)!.accounts;

const T = 1_796_623_200;
const A = "ab".repeat(32);
const C = "cd".repeat(32);
const i64 = (n: number) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigInt64(0, BigInt(n), true);
  return [...b];
};
const u64 = (n: bigint) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, n, true);
  return [...b];
};
const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24];
const bytes = (hex: string) => hex.match(/../g)!.map((x) => parseInt(x, 16));
const key = (a: string) => [...getAddressEncoder().encode(address(a))];

const admin = createNoopSigner(ADMIN);
const team = createNoopSigner(address("7ehvtHB88HLcSxdx1Afqxh32iGjqTecsJnfC16MY6WQW"));

/** Roles of an instruction's accounts must be the IDL's, in the IDL's order. */
function expectRoles(ix: { accounts?: readonly { role: AccountRole }[] }, name: string) {
  const want = idlAccounts(name).map((a) =>
    a.signer
      ? a.writable
        ? AccountRole.WRITABLE_SIGNER
        : AccountRole.READONLY_SIGNER
      : a.writable
        ? AccountRole.WRITABLE
        : AccountRole.READONLY,
  );
  expect(ix.accounts?.map((a) => a.role)).toEqual(want);
}

describe("ids", () => {
  it("match the deployed program and the admin baked into it", () => {
    expect(PROGRAM_ID).toBe(idl.address);
    const houseSeeds = idlAccounts("settle").find((a) => a.name === "house_entrant")!.pda!.seeds;
    expect(houseSeeds[1]!.value).toEqual(key(ADMIN));
  });
});

describe("instructions", () => {
  it("open_period encodes config, prereg, start and official after the IDL discriminator", async () => {
    const ix = await openPeriodIx({
      admin,
      configHashHex: A,
      preregHashHex: C,
      startT: T,
      official: true,
    });
    expect([...ix.data!]).toEqual([
      ...ixDisc("open_period"),
      ...bytes(A),
      ...bytes(C),
      ...i64(T),
      1,
    ]);
    expectRoles(ix, "open_period");
    expect(ix.accounts![0]!.address).toBe(await periodPda(A, T));
    expect(ix.programAddress).toBe(PROGRAM_ID);
  });

  it("register_entrant encodes the name as a borsh string", async () => {
    const ix = await registerEntrantIx({ authority: team, name: "house" });
    expect([...ix.data!]).toEqual([
      ...ixDisc("register_entrant"),
      ...u32(5),
      ...Buffer.from("house"),
    ]);
    expectRoles(ix, "register_entrant");
    expect(ix.accounts![0]!.address).toBe(await entrantPda(team.address));
  });

  it("seal encodes the hour and the commitment, under the signer's entrant", async () => {
    const ix = await sealIx({
      authority: team,
      periodConfigHashHex: A,
      periodStartT: T,
      t: T + 3600,
      commitmentHex: C,
    });
    expect([...ix.data!]).toEqual([...ixDisc("seal"), ...i64(T + 3600), ...bytes(C)]);
    expectRoles(ix, "seal");
    const entrant = await entrantPda(team.address);
    expect(ix.accounts!.slice(0, 3).map((a) => a.address)).toEqual([
      await sealPda(entrant, T + 3600),
      entrant,
      await periodPda(A, T),
    ]);
  });

  it("settle encodes the hour and the outcomes hash, against the house seal", async () => {
    const ix = await settleIx({ admin, t: T, outcomesHashHex: A });
    expect([...ix.data!]).toEqual([...ixDisc("settle"), ...i64(T), ...bytes(A)]);
    expectRoles(ix, "settle");
    const house = await entrantPda(ADMIN);
    expect(ix.accounts!.slice(0, 3).map((a) => a.address)).toEqual([
      await settlementPda(T),
      house,
      await sealPda(house, T),
    ]);
  });

  it("rejects hashes that are not 32 bytes of hex", async () => {
    await expect(
      openPeriodIx({ admin, configHashHex: "abc", preregHashHex: C, startT: T, official: false }),
    ).rejects.toThrow(/32-byte hex/);
  });
});

describe("account decoders", () => {
  const period = [
    ...accDisc("Period"),
    ...bytes(A),
    ...bytes(C),
    ...i64(T),
    1,
    ...i64(T - 900),
    ...u64(530n),
    254,
  ];
  const entrantName = [...Buffer.from("house"), ...new Array(27).fill(0)];
  const entrant = [
    ...accDisc("Entrant"),
    ...key(ADMIN),
    ...entrantName,
    ...i64(T - 1000),
    ...u32(7),
    253,
  ];
  const someKey = "7ehvtHB88HLcSxdx1Afqxh32iGjqTecsJnfC16MY6WQW";
  const seal = [
    ...accDisc("Seal"),
    ...key(someKey),
    ...key(ADMIN),
    ...i64(T),
    ...bytes(C),
    ...i64(T - 120),
    ...u64(531n),
    252,
  ];
  const settlement = [
    ...accDisc("Settlement"),
    ...key(someKey),
    ...i64(T),
    ...bytes(A),
    ...i64(T + 3900),
    251,
  ];

  it("read every field in the IDL's order", () => {
    expect(decodePeriod(new Uint8Array(period))).toEqual({
      configHash: A,
      preregHash: C,
      startT: T,
      official: true,
      openedAt: T - 900,
      openedSlot: 530n,
    });
    expect(decodeEntrant(new Uint8Array(entrant))).toEqual({
      authority: ADMIN,
      name: "house",
      createdAt: T - 1000,
      sealCount: 7,
    });
    expect(decodeSeal(new Uint8Array(seal))).toEqual({
      entrant: someKey,
      period: ADMIN,
      t: T,
      commitment: C,
      sealedAt: T - 120,
      slot: 531n,
    });
    expect(decodeSettlement(new Uint8Array(settlement))).toEqual({
      period: someKey,
      t: T,
      outcomesHash: A,
      settledAt: T + 3900,
    });
  });

  it("return null for another account type or short data", () => {
    expect(decodeSeal(new Uint8Array(period))).toBeNull();
    expect(decodePeriod(new Uint8Array(period.slice(0, 40)))).toBeNull();
    expect(decodeSettlement(new Uint8Array(0))).toBeNull();
  });

  it("read the slot and upgrade authority of a ProgramData account", () => {
    const head = [...u32(3), ...u64(530424380n)];
    expect(decodeProgramData(new Uint8Array([...head, 1, ...key(someKey), 0, 0]))).toEqual({
      slot: 530424380n,
      authority: someKey,
    });
    expect(decodeProgramData(new Uint8Array([...head, 0]))).toEqual({
      slot: 530424380n,
      authority: null,
    });
    expect(decodeProgramData(new Uint8Array([...u32(2), ...u64(1n), 0]))).toBeNull();
  });
});
