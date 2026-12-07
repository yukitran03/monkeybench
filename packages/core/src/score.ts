/** Outcome of a call: 1 if the event happened, 0 if not. */
export type Outcome = 0 | 1;

/** Brier score of one probability call: (p − y)². Lower is better. */
export function brier(p: number, y: Outcome): number {
  return (p - y) ** 2;
}

/** Mean Brier score over calls. @throws on an empty list. */
export function meanBrier(items: readonly { p: number; y: Outcome }[]): number {
  if (items.length === 0) throw new Error("meanBrier: no items");
  return items.reduce((sum, { p, y }) => sum + brier(p, y), 0) / items.length;
}

/** Brier skill score against a reference: 1 − bs / bsRef. Positive means better than the reference. */
export function brierSkill(bs: number, bsRef: number): number {
  return 1 - bs / bsRef;
}

/** Climatology forecast: the base rate of earlier outcomes, or 0.5 when there are none. */
export function climatologyP(priorOutcomes: readonly Outcome[]): number {
  if (priorOutcomes.length === 0) return 0.5;
  return priorOutcomes.reduce<number>((sum, y) => sum + y, 0) / priorOutcomes.length;
}

/** Share of monkeys with a worse (higher) Brier than the variant; ties count half. */
export function percentileVsMonkeys(variantBrier: number, monkeyBriers: readonly number[]): number {
  if (monkeyBriers.length === 0) throw new Error("percentileVsMonkeys: no monkeys");
  const score = monkeyBriers.reduce(
    (sum, m) => sum + (m > variantBrier ? 1 : m === variantBrier ? 0.5 : 0),
    0,
  );
  return score / monkeyBriers.length;
}

/** One paired comparison: the memory variant and its memory-off twin on the same token and hour. */
export interface Pair {
  pOn: number;
  pOff: number;
  y: Outcome;
  batch: number;
}

/** Mean of brier(on) − brier(off). Negative means memory helped. @throws on an empty list. */
export function pairedDelta(pairs: readonly Pair[]): number {
  if (pairs.length === 0) throw new Error("pairedDelta: no pairs");
  return (
    pairs.reduce((sum, { pOn, pOff, y }) => sum + brier(pOn, y) - brier(pOff, y), 0) / pairs.length
  );
}
