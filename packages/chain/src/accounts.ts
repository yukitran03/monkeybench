import { getAddressDecoder, type Address } from "@solana/kit";
import { MONKEYS, type Card } from "./arena";
import { toHex } from "./bytes";
import { ACCOUNT } from "./ids";

export interface PeriodAccount {
  configHash: string;
  preregHash: string;
  startT: number;
  official: boolean;
  openedAt: number;
  openedSlot: bigint;
}

export interface EntrantAccount {
  authority: Address;
  name: string;
  createdAt: number;
  sealCount: number;
}

export interface SealAccount {
  entrant: Address;
  period: Address;
  t: number;
  commitment: string;
  sealedAt: number;
  slot: bigint;
}

export interface SettlementAccount {
  period: Address;
  t: number;
  outcomesHash: string;
  settledAt: number;
}

/** Reads fields in order after an 8-byte Anchor discriminator; null if the type or size is off. */
function reader(data: Uint8Array, discriminator: readonly number[], size: number) {
  if (data.length < size || discriminator.some((b, i) => data[i] !== b)) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let at = 8;
  const take = (n: number) => data.subarray(at, (at += n));
  return {
    key: () => getAddressDecoder().decode(take(32)),
    hash: () => toHex(take(32)),
    i64: () => Number(view.getBigInt64((at += 8) - 8, true)),
    u64: () => view.getBigUint64((at += 8) - 8, true),
    u32: () => view.getUint32((at += 4) - 4, true),
    bool: () => take(1)[0] === 1,
    bytes: (n: number) => take(n),
  };
}

export function decodePeriod(data: Uint8Array): PeriodAccount | null {
  const r = reader(data, ACCOUNT.Period, 98);
  if (r === null) return null;
  return {
    configHash: r.hash(),
    preregHash: r.hash(),
    startT: r.i64(),
    official: r.bool(),
    openedAt: r.i64(),
    openedSlot: r.u64(),
  };
}

export function decodeEntrant(data: Uint8Array): EntrantAccount | null {
  const r = reader(data, ACCOUNT.Entrant, 85);
  if (r === null) return null;
  const authority = r.key();
  const raw = r.bytes(32);
  const end = raw.indexOf(0);
  return {
    authority,
    name: new TextDecoder().decode(end < 0 ? raw : raw.subarray(0, end)),
    createdAt: r.i64(),
    sealCount: r.u32(),
  };
}

export function decodeSeal(data: Uint8Array): SealAccount | null {
  const r = reader(data, ACCOUNT.Seal, 129);
  if (r === null) return null;
  return {
    entrant: r.key(),
    period: r.key(),
    t: r.i64(),
    commitment: r.hash(),
    sealedAt: r.i64(),
    slot: r.u64(),
  };
}

export function decodeSettlement(data: Uint8Array): SettlementAccount | null {
  const r = reader(data, ACCOUNT.Settlement, 89);
  if (r === null) return null;
  return { period: r.key(), t: r.i64(), outcomesHash: r.hash(), settledAt: r.i64() };
}

/**
 * The upgradeable loader's ProgramData header: `u32 3`, the slot of the last deploy, and the
 * upgrade authority (none once the program is frozen).
 */
export function decodeProgramData(
  data: Uint8Array,
): { slot: bigint; authority: Address | null } | null {
  if (data.length < 13) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(0, true) !== 3) return null;
  const slot = view.getBigUint64(4, true);
  if (data[12] === 0) return { slot, authority: null };
  if (data[12] !== 1 || data.length < 45) return null;
  return { slot, authority: getAddressDecoder().decode(data.subarray(13, 45)) };
}

export interface RoundAccount {
  t: number;
  n: number;
  tokens: Address[];
  pools: Address[];
  cost: number[];
  universeHash: string;
  openedAt: number;
}

export interface OutcomesAccount {
  t: number;
  n: number;
  entry: number[];
  exit: number[];
  voidMask: number;
  upMask: number;
  candlesHash: string;
  postedAt: number;
}

export interface EntryAccount {
  seal: Address;
  entrant: Address;
  period: Address;
  t: number;
  n: number;
  ps: number[];
  forfeited: boolean;
  /** Tokens scored; for a forfeit, the calls counted as missed. */
  scored: number;
  brierHour: number;
  monkeysWorseHour: number;
  monkeysTiedHour: number;
  at: number;
}

export type ScorecardAccount = Card & { entrant: Address; period: Address };

/** Fixed-offset reads after the discriminator; null if the type or size is off. */
function at(data: Uint8Array, discriminator: readonly number[], size: number) {
  if (data.length < size || discriminator.some((b, i) => data[i] !== b)) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return {
    key: (o: number) => getAddressDecoder().decode(data.subarray(o, o + 32)),
    hash: (o: number) => toHex(data.subarray(o, o + 32)),
    i64: (o: number) => Number(view.getBigInt64(o, true)),
    u64: (o: number) => view.getBigUint64(o, true),
    u32: (o: number) => view.getUint32(o, true),
    u16: (o: number) => view.getUint16(o, true),
    f64: (o: number) => view.getFloat64(o, true),
    u8: (o: number) => data[o]!,
  };
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export function decodeRound(data: Uint8Array): RoundAccount | null {
  const r = at(data, ACCOUNT.Round, 778);
  if (r === null) return null;
  const n = r.u8(16);
  return {
    t: r.i64(8),
    n,
    tokens: range(n).map((i) => r.key(17 + 32 * i)),
    pools: range(n).map((i) => r.key(337 + 32 * i)),
    cost: range(n).map((i) => r.f64(657 + 8 * i)),
    universeHash: r.hash(737),
    openedAt: r.i64(769),
  };
}

export function decodeOutcomes(data: Uint8Array): OutcomesAccount | null {
  const r = at(data, ACCOUNT.Outcomes, 222);
  if (r === null) return null;
  const n = r.u8(16);
  return {
    t: r.i64(8),
    n,
    entry: range(n).map((i) => r.f64(17 + 8 * i)),
    exit: range(n).map((i) => r.f64(97 + 8 * i)),
    voidMask: r.u16(177),
    upMask: r.u16(179),
    candlesHash: r.hash(181),
    postedAt: r.i64(213),
  };
}

export function decodeEntry(data: Uint8Array): EntryAccount | null {
  const r = at(data, ACCOUNT.Entry, 152);
  if (r === null) return null;
  const n = r.u8(112);
  return {
    seal: r.key(8),
    entrant: r.key(40),
    period: r.key(72),
    t: r.i64(104),
    n,
    ps: range(n).map((i) => r.u16(113 + 2 * i)),
    forfeited: r.u8(133) === 1,
    scored: r.u8(134),
    brierHour: r.u32(135),
    monkeysWorseHour: r.u16(139),
    monkeysTiedHour: r.u16(141),
    at: r.i64(143),
  };
}

/** The zero-copy scorecard: 1,000 monkey totals from offset 8, then the fixed fields. */
export function decodeScorecard(data: Uint8Array): ScorecardAccount | null {
  const r = at(data, ACCOUNT.Scorecard, 8120);
  if (r === null) return null;
  return {
    monkeyTotals: range(MONKEYS).map((m) => r.u64(8 + 8 * m)),
    brierSum: r.u64(8008),
    firstT: r.i64(8016),
    lastT: r.i64(8024),
    entrant: r.key(8032),
    period: r.key(8064),
    hours: r.u32(8096),
    calls: r.u32(8100),
    missedHours: r.u32(8104),
    missedCalls: r.u32(8108),
    monkeysWorse: r.u16(8112),
    monkeysTied: r.u16(8114),
  };
}
