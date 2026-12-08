import { randomBytes } from "node:crypto";
import { entryCommitment } from "@monkeybench/chain";
import { canonicalJson, sha256Hex, type UniverseEntry } from "@monkeybench/core";
import { address } from "@solana/kit";
import type { Ctx, PeriodRef } from "../ctx";
import { candlesPath, momentumPs } from "@monkeybench/examples/enter-agent";
import { ARENA_TEAMS, EXAMPLE_TEAM } from "../house-agents";
import { settleUniverse, type SettleToken } from "./settle";

// The arena each hour: open the Round at T−15′, seal one entry per team before T, post the
// CoinGecko outcomes after T+65′, reveal the teams' entries, and a day later forfeit the outside
// seals nobody revealed. Every step records its result and never throws into the tick.

const SEAL_BEFORE_T_SEC = 60;
const OUTCOMES_AFTER_T_SEC = 65 * 60;
const REVEAL_WINDOW_SEC = 86_400;
/** Margin after the window before forfeiting, so the chain's clock has surely passed it. */
const FORFEIT_MARGIN_SEC = 300;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** sha256 of the canonical JSON universe, as the house batch record holds it. */
export function universeHash(universe: readonly SettleToken[]): string {
  return sha256Hex(canonicalJson(universe.map(({ token, pool, c }) => ({ token, pool, c }))));
}

/** Opens hour T's Round on chain from the CoinGecko universe; a failure is recorded, not thrown. */
export async function openArenaRound(
  ctx: Ctx,
  T: number,
  universe: readonly UniverseEntry[],
): Promise<void> {
  const tokens = universe.map(({ token, pool, c }) => ({ token, pool, c }));
  const hash = universeHash(tokens);
  try {
    const roundSig = await ctx.solana.openRound({
      t: T,
      tokens: tokens.map((e) => e.token),
      pools: tokens.map((e) => e.pool),
      cost: tokens.map((e) => e.c),
      universeHashHex: hash,
    });
    await ctx.repo.upsertArenaRound(T, { tokens, universeHash: hash, status: "opened", roundSig });
  } catch (error) {
    console.error(`round ${T}: ${message(error)}`);
    await ctx.repo.upsertArenaRound(T, {
      tokens,
      universeHash: hash,
      status: "failed",
      error: message(error),
    });
  }
}

/**
 * The example team's calls: the published momentum rule on each pool's CoinGecko minute candles.
 * Null when CoinGecko did not answer for every token, so the team sits the hour out.
 */
async function examplePs(ctx: Ctx, tokens: readonly SettleToken[]): Promise<number[] | null> {
  const bodies: unknown[] = [];
  for (const e of tokens) {
    const res = await ctx.cg.get(candlesPath(e.pool));
    if (res.status !== 200) return null;
    bodies.push(res.json);
  }
  return momentumPs(bodies);
}

/** A house variant's calls in Round order, in basis points; null unless it called every token. */
function variantPs(
  calls: readonly { variant: string; token: string; p: number }[],
  team: string,
  tokens: readonly SettleToken[],
): number[] | null {
  const own = new Map(calls.filter((c) => c.variant === team).map((c) => [c.token, c.p]));
  if (own.size !== tokens.length || !tokens.every((e) => own.has(e.token))) return null;
  return tokens.map((e) => Math.round(own.get(e.token)! * 10_000));
}

/**
 * Seals one entry per team whose calls cover every token of the Round, before T−1′. The salt and
 * the probabilities are stored before the seal is sent, and a rerun reuses them.
 */
export async function sealArenaEntries(ctx: Ctx, T: number, period: PeriodRef): Promise<void> {
  const round = await ctx.repo.getArenaRound(T);
  if (round?.status !== "opened") return;
  const tokens = round.tokens as SettleToken[];
  const calls = await ctx.repo.callsFor(T);
  for (const team of ARENA_TEAMS) {
    if (ctx.clock.nowSec() >= T - SEAL_BEFORE_T_SEC) return;
    const existing = (await ctx.repo.arenaEntriesFor(T)).find((e) => e.team === team);
    if (existing !== undefined && existing.status !== "pending") continue;
    try {
      const ps =
        team === EXAMPLE_TEAM ? await examplePs(ctx, tokens) : variantPs(calls, team, tokens);
      if (ps === null) continue;
      const wallet = await ctx.solana.ensureTeam(team);
      const entrant = await ctx.solana.teamEntrant(team);
      const saltHex = randomBytes(32).toString("hex");
      await ctx.repo.insertArenaEntry({
        t: T,
        team,
        authority: wallet,
        ps,
        saltHex,
        commitment: entryCommitment({ t: T, entrant: address(entrant), ps, saltHex }),
        periodConfigHash: period.configHash,
        periodStartT: period.startT,
        status: "pending",
      });
      // A rerun keeps the first row's salt, so it seals that row's commitment.
      const row = (await ctx.repo.arenaEntriesFor(T)).find((e) => e.team === team)!;
      const sealSig = await ctx.solana.sealEntry({
        team,
        t: T,
        commitmentHex: row.commitment,
        period: { configHash: row.periodConfigHash, startT: row.periodStartT },
      });
      await ctx.repo.updateArenaEntry(T, team, { status: "sealed", sealSig });
    } catch (error) {
      console.error(`entry ${team} ${T}: ${message(error)}`);
      await ctx.repo.updateArenaEntry(T, team, { error: message(error) });
    }
  }
}

/** True for a price CoinGecko gave and the program will accept. */
const priced = (x: number | null): x is number => x !== null && Number.isFinite(x) && x > 0;

/**
 * Posts hour T's outcomes after T+65′. It uses the outcome rows stepSettle stored; when the house
 * batch will never settle (it was missed), it settles the Round's tokens itself. A token without
 * a usable entry and exit price goes up as void, with prices 0 and 0.
 */
export async function postArenaOutcomes(ctx: Ctx, T: number): Promise<void> {
  const round = await ctx.repo.getArenaRound(T);
  if (round === undefined || ctx.clock.nowSec() < T + OUTCOMES_AFTER_T_SEC) return;
  if (round.status === "failed") {
    // open_round can land after the worker gave up on its confirmation. By T+65′ it has landed
    // or expired: the Round account settles which, and only our own universe counts.
    if ((await ctx.solana.roundUniverseHash(T)) !== round.universeHash) return;
    await ctx.repo.upsertArenaRound(T, { status: "opened", error: null });
  } else if (round.status !== "opened") return;
  const tokens = round.tokens as SettleToken[];
  let rows = await ctx.repo.outcomesFor(T);
  if (rows.length === 0) {
    const status = (await ctx.repo.getBatch(T))?.status;
    if (status === "committed") return; // stepSettle stores them first
    const { outcomes, candleRows } = await settleUniverse(ctx, T, tokens);
    await ctx.repo.insertSnapshots(candleRows);
    await ctx.repo.insertOutcomes(outcomes);
    rows = await ctx.repo.outcomesFor(T);
  }
  const byToken = new Map(rows.map((r) => [r.token, r]));
  const settleBodies = new Map(
    (await ctx.repo.snapshotsFor(T))
      .filter((s) => s.kind === "settle")
      .map((s) => [s.token, s.bodySha256]),
  );
  const entry: number[] = [];
  const exit: number[] = [];
  let voidMask = 0;
  tokens.forEach((e, i) => {
    const o = byToken.get(e.token);
    if (o !== undefined && !o.void && priced(o.entry) && priced(o.exit)) {
      entry.push(o.entry);
      exit.push(o.exit);
    } else {
      entry.push(0);
      exit.push(0);
      voidMask |= 1 << i;
    }
  });
  const candlesHash = sha256Hex(
    canonicalJson(tokens.map((e) => settleBodies.get(e.token) ?? null)),
  );
  const outcomesSig = await ctx.solana.postOutcomes({
    t: T,
    entry,
    exit,
    voidMask,
    candlesHashHex: candlesHash,
  });
  await ctx.repo.upsertArenaRound(T, { status: "posted", outcomesSig, candlesHash });
}

/** Reveals the teams' sealed entries of hour T; one that can't be revealed in time is failed. */
export async function revealArenaEntries(ctx: Ctx, T: number): Promise<void> {
  const round = await ctx.repo.getArenaRound(T);
  if (round?.status !== "posted") return;
  for (const entry of await ctx.repo.arenaEntriesFor(T)) {
    // A pending entry may have been sealed with its status lost (a dropped confirmation, a
    // restart): try it too. Without a seal on chain the reveal just fails.
    if (entry.status !== "sealed" && entry.status !== "pending") continue;
    try {
      const revealSig = await ctx.solana.revealEntry({
        team: entry.team,
        t: T,
        ps: entry.ps as number[],
        saltHex: entry.saltHex,
      });
      await ctx.repo.updateArenaEntry(T, entry.team, { status: "revealed", revealSig });
    } catch (error) {
      console.error(`reveal ${entry.team} ${T}: ${message(error)}`);
      const closed = ctx.clock.nowSec() > round.updatedAt.getTime() / 1000 + REVEAL_WINDOW_SEC;
      await ctx.repo.updateArenaEntry(T, entry.team, {
        error: message(error),
        ...(closed ? { status: "failed" as const } : {}),
      });
    }
  }
}

/**
 * A day after a round's outcomes, forfeits every seal of that hour that nobody revealed, then
 * closes the round. A round with a failed forfeit stays open and is tried again next tick.
 */
export async function forfeitDue(ctx: Ctx, now: number): Promise<void> {
  for (const round of await ctx.repo.arenaRoundsWithStatus(["posted"])) {
    const postedAt = round.updatedAt.getTime() / 1000;
    if (now <= postedAt + REVEAL_WINDOW_SEC + FORFEIT_MARGIN_SEC) continue;
    let failed = 0;
    for (const open of await ctx.solana.unrevealedSeals(round.t)) {
      try {
        await ctx.solana.forfeit({ ...open, t: round.t });
      } catch (error) {
        failed++;
        console.error(`forfeit ${open.seal}: ${message(error)}`);
      }
    }
    if (failed === 0) await ctx.repo.upsertArenaRound(round.t, { status: "closed" });
  }
}
