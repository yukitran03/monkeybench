import { getAddressEncoder, getProgramDerivedAddress, type Address } from "@solana/kit";
import { hash32, i64 } from "./bytes";
import { ADMIN, PROGRAM_ID } from "./ids";

const enc = new TextEncoder();

async function pda(...seeds: Uint8Array[]): Promise<Address> {
  const [found] = await getProgramDerivedAddress({ programAddress: PROGRAM_ID, seeds });
  return found;
}

/** `["period", config_hash, start_t]`: one account per config and first hour. */
export function periodPda(configHashHex: string, startT: number): Promise<Address> {
  return pda(enc.encode("period"), hash32(configHashHex), i64(startT));
}

/** `["entrant", authority]`: one team per wallet. */
export function entrantPda(authority: Address): Promise<Address> {
  return pda(enc.encode("entrant"), new Uint8Array(getAddressEncoder().encode(authority)));
}

/** The house team: the entrant of ADMIN. */
export function houseEntrantPda(): Promise<Address> {
  return entrantPda(ADMIN);
}

/** `["seal", entrant, t]`: one seal per team per hour, whatever the period. */
export function sealPda(entrant: Address, t: number): Promise<Address> {
  return pda(enc.encode("seal"), new Uint8Array(getAddressEncoder().encode(entrant)), i64(t));
}

/** `["settle", t]`: one settlement per hour. */
export function settlementPda(t: number): Promise<Address> {
  return pda(enc.encode("settle"), i64(t));
}
