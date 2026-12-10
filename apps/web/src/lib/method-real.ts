// A real hour for the method page's figures: one house team's sealed calls, CoinGecko's prices
// for the hour as posted on Solana, and the program's own 1,000 monkeys, recomputed here.

import { entrantPda, monkeySeed, monkeyShuffles, scoreHour } from "@monkeybench/chain";
import type { Repo } from "@monkeybench/db";
import { address } from "@solana/kit";
import type { ShuffleData } from "@/components/method/figures";
import { arenaReader } from "./arena";
import { RPC_URL } from "./arena-data";
import { cached } from "./db";
import { sealView } from "./method-demo";

const P_MAX = 10_000;
const UNIT = P_MAX * P_MAX;
/** Shuffles drawn one by one in the figure. */
const SHOWN = 24;
/** Columns in the figure's histogram, at most. */
const BINS = 15;

export interface HourFacts {
  t: number;
  /** The team's on-chain name. */
  team: string;
  entrant: string;
  /** Basis points, in the round's order. */
  ps: number[];
  saltHex: string;
  /** Token symbols, in the round's order. */
  symbols: string[];
  entry: number[];
  exit: number[];
  upMask: number;
  voidMask: number;
}

export interface MethodHour {
  t: number;
  team: string;
  shuffle: ShuffleData;
  beaten: number;
  seal: ReturnType<typeof sealView>;
}

/** Scores the hour with the program's rules and lays it out for the figures. */
export function methodHour(f: HourFacts): MethodHour {
  const seedHex = monkeySeed({ t: f.t, entry: f.entry, exit: f.exit, voidMask: f.voidMask });
  const score = scoreHour({ ps: f.ps, upMask: f.upMask, voidMask: f.voidMask, seedHex });
  const scored = f.ps.map((_, i) => i).filter((i) => ((f.voidMask >> i) & 1) === 0);
  const totals = score.monkeyHour.map((m) => Number(m) / UNIT);
  const counts = new Map<number, number>();
  for (const total of totals) counts.set(total, (counts.get(total) ?? 0) + 1);
  // Many distinct totals (ten tokens give hundreds) are gathered into equal columns.
  if (counts.size > BINS) {
    const lo = Math.min(...totals);
    const width = (Math.max(...totals) - lo) / BINS;
    counts.clear();
    for (const total of totals) {
      const bin = Math.min(BINS - 1, Math.floor((total - lo) / width));
      const center = lo + (bin + 0.5) * width;
      counts.set(center, (counts.get(center) ?? 0) + 1);
    }
  }
  const worse = score.monkeyHour.filter((m) => m > score.brier).length;
  const tied = score.monkeyHour.filter((m) => m === score.brier).length;
  return {
    t: f.t,
    team: f.team,
    shuffle: {
      tokens: scored.map((i) => ({
        symbol: f.symbols[i] ?? "?",
        y: ((f.upMask >> i) & 1) === 1 ? 1 : 0,
      })),
      team: scored.map((i) => f.ps[i]! / P_MAX),
      teamTotal: Number(score.brier) / UNIT,
      shuffles: monkeyShuffles({ ps: f.ps, voidMask: f.voidMask, seedHex }, SHOWN).map((ps, m) => ({
        ps: ps.map((p) => p / P_MAX),
        total: totals[m]!,
      })),
      histogram: [...counts]
        .map(([total, count]) => ({ total, count }))
        .sort((a, b) => a.total - b.total),
      beaten: worse + tied / 2,
    },
    beaten: worse + tied / 2,
    seal: sealView({ t: f.t, entrant: f.entrant, ps: f.ps, saltHex: f.saltHex }),
  };
}

/** The on-chain name of a team the worker runs: mb-<variant> for house variants. */
const onChainName = (team: string) =>
  team === "example-momentum" || team.startsWith("smoke-") ? team : `mb-${team}`;

/**
 * The newest hour a house team has revealed, with at least two scored tokens; the leading team
 * first if it played that hour. Null when there is none yet, or the chain can't be read.
 */
export async function loadMethodHour(
  repo: Repo | null,
  prefer: string | null,
): Promise<MethodHour | null> {
  if (repo === null) return null;
  return cached(`method-hour:${prefer ?? ""}`, 5 * 60_000, async () => {
    const rounds = (await repo.arenaRoundsWithStatus(["posted", "closed"])).slice(-12).reverse();
    const reader = arenaReader(RPC_URL);
    for (const round of rounds) {
      const entries = (await repo.arenaEntriesFor(round.t)).filter(
        (e) => e.status === "revealed" && !e.team.startsWith("smoke-"),
      );
      const entry =
        entries.find((e) => onChainName(e.team) === prefer) ??
        entries.find((e) => e.team !== "example-momentum") ??
        entries[0];
      if (entry === undefined) continue;
      const outcomes = (await reader.outcomesMany([round.t])).get(round.t);
      if (outcomes === undefined) continue;
      const ps = entry.ps as number[];
      const scored = ps.filter((_, i) => ((outcomes.voidMask >> i) & 1) === 0).length;
      if (scored < 2) continue;
      const universe = ((await repo.getBatch(round.t))?.universe ?? []) as {
        token: string;
        symbol: string;
      }[];
      const symbolOf = new Map(universe.map((u) => [u.token, u.symbol]));
      const tokens = (round.tokens as { token: string }[]).map((x) => x.token);
      return methodHour({
        t: round.t,
        team: onChainName(entry.team),
        entrant: await entrantPda(address(entry.authority)),
        ps,
        saltHex: entry.saltHex,
        symbols: tokens.map((token) => symbolOf.get(token) ?? `${token.slice(0, 4)}…`),
        entry: outcomes.entry,
        exit: outcomes.exit,
        upMask: outcomes.upMask,
        voidMask: outcomes.voidMask,
      });
    }
    return null;
  }).catch(() => null);
}
