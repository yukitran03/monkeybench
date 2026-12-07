import { getAddressDecoder, type Address } from "@solana/kit";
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
