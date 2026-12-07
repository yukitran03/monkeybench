import { sha256Hex } from "@monkeybench/core";

const ANCHOR_HEADING = "## Anchored at";
const START_BEFORE_T_SEC = 15 * 60;

/** SHA-256 of the pre-registration text above the "Anchored at" heading, which is filled in later. */
export function preregHash(text: string): string {
  const at = text.indexOf(ANCHOR_HEADING);
  if (at < 0) throw new Error(`pre-registration has no "${ANCHOR_HEADING}" heading`);
  return sha256Hex(text.slice(0, at));
}

/** The first hour whose pipeline has not started yet (each hour starts at T−15′). */
export function firstOfficialT(nowSec: number): number {
  const next = Math.floor(nowSec / 3600) * 3600 + 3600;
  return nowSec < next - START_BEFORE_T_SEC ? next : next + 3600;
}
