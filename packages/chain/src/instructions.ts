import {
  AccountRole,
  getAddressEncoder,
  type Address,
  type AccountMeta,
  type AccountSignerMeta,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import { concat, f64Vec, hash32, i64, u16, u16Vec, u32 } from "./bytes";
import { COMPUTE_BUDGET_PROGRAM, IX, PROGRAM_ID, SYSTEM_PROGRAM } from "./ids";
import {
  entrantPda,
  entryPda,
  houseEntrantPda,
  outcomesPda,
  periodPda,
  roundPda,
  scorecardPda,
  sealPda,
  settlementPda,
} from "./pda";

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

const addressBytes = (a: Address) => getAddressEncoder().encode(a);

/** A borsh vector of addresses. */
function addressVec(xs: readonly Address[]): Uint8Array {
  return concat(u32(xs.length), ...xs.map(addressBytes));
}

/** Fixes hour `t`'s tokens, pools and cost thresholds before t. Admin only. */
export async function openRoundIx(input: {
  admin: TransactionSigner;
  t: number;
  tokens: readonly Address[];
  pools: readonly Address[];
  cost: readonly number[];
  universeHashHex: string;
}): Promise<Instruction> {
  return ix(
    [writable(await roundPda(input.t)), signer(input.admin), readonly(SYSTEM_PROGRAM)],
    concat(
      IX.openRound,
      i64(input.t),
      addressVec(input.tokens),
      addressVec(input.pools),
      f64Vec(input.cost),
      hash32(input.universeHashHex),
    ),
  );
}

/** Posts hour `t`'s CoinGecko entry and exit prices (0 and 0 for a void token). Admin only. */
export async function postOutcomesIx(input: {
  admin: TransactionSigner;
  t: number;
  entry: readonly number[];
  exit: readonly number[];
  voidMask: number;
  candlesHashHex: string;
}): Promise<Instruction> {
  return ix(
    [
      writable(await outcomesPda(input.t)),
      readonly(await roundPda(input.t)),
      signer(input.admin),
      readonly(SYSTEM_PROGRAM),
    ],
    concat(
      IX.postOutcomes,
      i64(input.t),
      f64Vec(input.entry),
      f64Vec(input.exit),
      u16(input.voidMask),
      hash32(input.candlesHashHex),
    ),
  );
}

/** Opens a team's scorecard for a period; the payer can be anyone. */
export async function openScorecardIx(input: {
  payer: TransactionSigner;
  period: Address;
  entrant: Address;
}): Promise<Instruction> {
  return ix(
    [
      writable(await scorecardPda(input.period, input.entrant)),
      readonly(input.period),
      readonly(input.entrant),
      signer(input.payer),
      readonly(SYSTEM_PROGRAM),
    ],
    new Uint8Array(IX.openScorecard),
  );
}

interface TeamHourInput {
  payer: TransactionSigner;
  /** The seal account, its entrant and period (as stored in the seal), and its hour. */
  seal: Address;
  entrant: Address;
  period: Address;
  t: number;
}

async function teamHourAccounts(input: TeamHourInput): Promise<AccountMeta[]> {
  return [
    writable(await entryPda(input.seal)),
    readonly(input.seal),
    readonly(input.entrant),
    readonly(await outcomesPda(input.t)),
    writable(await scorecardPda(input.period, input.entrant)),
    signer(input.payer),
    readonly(SYSTEM_PROGRAM),
  ];
}

/** Reveals a sealed hour's calls (basis points, Round order) and salt; anyone may send it. */
export async function revealIx(
  input: TeamHourInput & { ps: readonly number[]; saltHex: string },
): Promise<Instruction> {
  return ix(
    await teamHourAccounts(input),
    concat(IX.reveal, u16Vec(input.ps), hash32(input.saltHex)),
  );
}

/** Counts a sealed hour that was not revealed within a day of its outcomes as missed. */
export async function forfeitIx(input: TeamHourInput): Promise<Instruction> {
  return ix(await teamHourAccounts(input), new Uint8Array(IX.forfeit));
}

/** Raises the transaction's compute limit; a reveal runs 1,000 monkeys. */
export function computeUnitLimitIx(units: number): Instruction {
  return { programAddress: COMPUTE_BUDGET_PROGRAM, accounts: [], data: concat([2], u32(units)) };
}
