/** The three analysts. Each runs with memory (+mem) and as a memory-off twin (-mem). */
export const ANALYSTS = ["flow", "safety", "momentum"] as const;
export type AnalystName = (typeof ANALYSTS)[number];

export const VARIANTS = [
  "flow+mem",
  "flow-mem",
  "safety+mem",
  "safety-mem",
  "momentum+mem",
  "momentum-mem",
] as const;
export type Variant = (typeof VARIANTS)[number];

export function parseVariant(variant: Variant): { analyst: AnalystName; memory: boolean } {
  const [analyst, suffix] = variant.split(/(?=[+-]mem$)/) as [AnalystName, string];
  return { analyst, memory: suffix === "+mem" };
}

/** The same analyst with the memory setting flipped. */
export function twinOf(variant: Variant): Variant {
  return (
    variant.endsWith("+mem") ? variant.replace("+mem", "-mem") : variant.replace("-mem", "+mem")
  ) as Variant;
}
