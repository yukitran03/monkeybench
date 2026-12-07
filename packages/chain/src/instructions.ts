import {
  AccountRole,
  type AccountMeta,
  type AccountSignerMeta,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import { concat, hash32, i64, u32 } from "./bytes";
import { IX, PROGRAM_ID, SYSTEM_PROGRAM } from "./ids";
import { entrantPda, houseEntrantPda, periodPda, sealPda, settlementPda } from "./pda";

const writable = (address: AccountMeta["address"]): AccountMeta => ({
  address,
  role: AccountRole.WRITABLE,
});
const readonly = (address: AccountMeta["address"]): AccountMeta => ({
  address,
  role: AccountRole.READONLY,
});
const signer = (s: TransactionSigner): AccountSignerMeta => ({
  address: s.address,
  role: AccountRole.WRITABLE_SIGNER,
  signer: s,
});

function ix(accounts: AccountMeta[], data: Uint8Array): Instruction {
  return { programAddress: PROGRAM_ID, accounts, data };
}

/** Anchors a period's config and pre-registration before its first hour. Admin only. */
export async function openPeriodIx(input: {
  admin: TransactionSigner;
  configHashHex: string;
  preregHashHex: string;
  startT: number;
  official: boolean;
}): Promise<Instruction> {
  const data = concat(
    IX.openPeriod,
    hash32(input.configHashHex),
    hash32(input.preregHashHex),
    i64(input.startT),
    [input.official ? 1 : 0],
  );
  return ix(
    [
      writable(await periodPda(input.configHashHex, input.startT)),
      signer(input.admin),
      readonly(SYSTEM_PROGRAM),
    ],
    data,
  );
}

/** Registers the signing wallet as a team (1–32 bytes of printable ASCII). */
export async function registerEntrantIx(input: {
  authority: TransactionSigner;
  name: string;
}): Promise<Instruction> {
  const name = new TextEncoder().encode(input.name);
  return ix(
    [
      writable(await entrantPda(input.authority.address)),
      signer(input.authority),
      readonly(SYSTEM_PROGRAM),
    ],
    concat(IX.registerEntrant, u32(name.length), name),
  );
}

/** Seals the signer's commitment for the hour `t` under the given period. */
export async function sealIx(input: {
  authority: TransactionSigner;
  periodConfigHashHex: string;
  periodStartT: number;
  t: number;
  commitmentHex: string;
}): Promise<Instruction> {
  const entrant = await entrantPda(input.authority.address);
  return ix(
    [
      writable(await sealPda(entrant, input.t)),
      writable(entrant),
      readonly(await periodPda(input.periodConfigHashHex, input.periodStartT)),
      signer(input.authority),
      readonly(SYSTEM_PROGRAM),
    ],
    concat(IX.seal, i64(input.t), hash32(input.commitmentHex)),
  );
}

/** Anchors the settlement hash of an hour the house sealed. Admin only. */
export async function settleIx(input: {
  admin: TransactionSigner;
  t: number;
  outcomesHashHex: string;
}): Promise<Instruction> {
  const house = await houseEntrantPda();
  return ix(
    [
      writable(await settlementPda(input.t)),
      readonly(house),
      readonly(await sealPda(house, input.t)),
      signer(input.admin),
      readonly(SYSTEM_PROGRAM),
    ],
    concat(IX.settle, i64(input.t), hash32(input.outcomesHashHex)),
  );
}
