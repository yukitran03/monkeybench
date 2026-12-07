import { bootstrapCI } from "./bootstrap";
import { sha256Hex } from "./hash";
import { sharedMonkeyBriers, type SharedMonkeyBatch } from "./monkeys";
import {
  brier,
  brierSkill,
  climatologyP,
  pairedDelta,
  percentileVsMonkeys,
  type Outcome,
  type Pair,
} from "./score";

/** One (hour, variant, token) cell. `missed` means the variant made no call that hour. */
export interface ScoreRow {
  t: number;
  memoSig: string;
  variant: string;
  analyst: string;
  memory: boolean;
  token: string;
  p: number | null;
  y: Outcome | null;
  void: boolean;
  missed: boolean;
}

export interface VariantScore {
  variant: string;
  calls: number;
  missed: number;
  voided: number;
  /** Mean Brier with missed calls counted as 1. */
  brier: number | null;
  /** Mean Brier of the calls actually made: the number its monkeys are compared with. */
  madeBrier: number | null;
  bss: number | null;
  monkeyPercentile: number | null;
}

export interface Scoreboard {
  variants: VariantScore[];
  pooled: {
    deltaBrier: number | null;
    ci: { lo: number; hi: number } | null;
    pairs: number;
    batches: number;
  };
  climatology: number;
  /** Each variant's monkeys: their cumulative Brier scores. */
  monkeys: Record<string, number[]>;
}

const BOOTSTRAP_B = 2000;
const BOOTSTRAP_SEED = sha256Hex("monkeybench:bootstrap:v1");

/**
 * Scores every variant (Brier, skill against climatology, percentile against M monkeys) and the
 * pooled memory effect: ΔBrier over (hour, analyst, token) pairs where both twins made a call.
 * Void tokens count nowhere; a missed call counts as Brier 1 on the leaderboard only.
 */
export function computeScoreboard(rows: readonly ScoreRow[], M = 1000): Scoreboard {
  const scored = rows.filter((r) => !r.void && r.y !== null);
  const hours = [...new Set(scored.map((r) => r.t))].sort((a, b) => a - b);

  // Climatology for hour t uses outcomes of earlier hours only.
  const outcomeByHourToken = new Map<string, Outcome>();
  for (const r of scored) outcomeByHourToken.set(`${r.t}|${r.token}`, r.y!);
  const climByHour = new Map<number, number>();
  const prior: Outcome[] = [];
  for (const t of hours) {
    climByHour.set(t, climatologyP(prior));
    for (const [key, y] of outcomeByHourToken) if (key.startsWith(`${t}|`)) prior.push(y);
  }

  // Monkey batches: per hour, the tokens in order and each present variant's p values.
  const monkeyBatches: SharedMonkeyBatch[] = [];
  for (const t of hours) {
    const hourRows = scored.filter((r) => r.t === t);
    const tokens = [...new Set(hourRows.map((r) => r.token))].sort();
    const ps: Record<string, number[]> = {};
    for (const variant of new Set(hourRows.map((r) => r.variant))) {
      const own = new Map(
        hourRows.filter((r) => r.variant === variant && !r.missed).map((r) => [r.token, r.p!]),
      );
      if (tokens.every((token) => own.has(token)))
        ps[variant] = tokens.map((token) => own.get(token)!);
    }
    monkeyBatches.push({
      memoSig: hourRows[0]!.memoSig,
      y: tokens.map((token) => outcomeByHourToken.get(`${t}|${token}`)!),
      ps,
    });
  }
  const monkeys = sharedMonkeyBriers(monkeyBatches, M);

  const variants = [...new Set(rows.map((r) => r.variant))].sort().map((variant): VariantScore => {
    const own = rows.filter((r) => r.variant === variant);
    const live = own.filter((r) => !r.void && r.y !== null);
    const made = live.filter((r) => !r.missed);
    const total = live.reduce((sum, r) => sum + (r.missed ? 1 : brier(r.p!, r.y!)), 0);
    const ref = live.reduce((sum, r) => sum + brier(climByHour.get(r.t)!, r.y!), 0);
    const madeBrier =
      made.length > 0 ? made.reduce((s, r) => s + brier(r.p!, r.y!), 0) / made.length : null;
    const brierAll = live.length > 0 ? total / live.length : null;
    return {
      variant,
      calls: made.length,
      missed: live.length - made.length,
      voided: own.length - live.length,
      brier: brierAll,
      madeBrier,
      bss: brierAll !== null && ref > 0 ? brierSkill(brierAll, ref / live.length) : null,
      monkeyPercentile:
        madeBrier !== null && monkeys[variant] !== undefined
          ? percentileVsMonkeys(madeBrier, monkeys[variant])
          : null,
    };
  });

  const byCell = new Map(scored.map((r) => [`${r.t}|${r.variant}|${r.token}`, r]));
  const pairs: Pair[] = [];
  for (const r of scored) {
    if (!r.memory || r.missed) continue;
    const twin = byCell.get(`${r.t}|${r.analyst}-mem|${r.token}`);
    if (twin === undefined || twin.missed) continue;
    pairs.push({ pOn: r.p!, pOff: twin.p!, y: r.y!, batch: r.t });
  }

  return {
    variants,
    pooled: {
      deltaBrier: pairs.length > 0 ? pairedDelta(pairs) : null,
      ci: pairs.length > 0 ? bootstrapCI(pairs, BOOTSTRAP_B, BOOTSTRAP_SEED) : null,
      pairs: pairs.length,
      batches: new Set(pairs.map((p) => p.batch)).size,
    },
    climatology: climatologyP([...outcomeByHourToken.values()]),
    monkeys,
  };
}
