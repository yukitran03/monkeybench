import { entryCommitment } from "@monkeybench/chain";
import { candlesPath, momentumPs } from "@monkeybench/examples/enter-agent";
import { createRepo, type Repo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  forfeitDue,
  openArenaRound,
  postArenaOutcomes,
  revealArenaEntries,
  sealArenaEntries,
  universeHash,
} from "../src/steps/arena";
import { settlePath } from "../src/steps/settle";
import { fakeAddress, fakeCoinGecko, fakeSolana, testCtx } from "./helpers";

const T = 1_796_623_200;
const PERIOD = { configHash: "ef".repeat(32), startT: T - 3600 };
const universe = [
  { token: "tokA", symbol: "AAA", pool: "poolA", reserveUsd: 100000, c: 0.009, rank: 1 },
  { token: "tokB", symbol: "BBB", pool: "poolB", reserveUsd: 90000, c: 0.01, rank: 2 },
  { token: "tokC", symbol: "CCC", pool: "poolC", reserveUsd: 80000, c: 0.011, rank: 3 },
];
const roundTokens = universe.map(({ token, pool, c }) => ({ token, pool, c }));

/** CoinGecko minute candles (newest first) from T−5′ to T+60′, close 1.00 then `exit`. */
function candles(exit: number) {
  const list: number[][] = [];
  for (let ts = T - 300; ts <= T + 3600; ts += 60) {
    const close = ts === T + 3600 ? exit : 1;
    list.push([ts, close, close, close, close, 50]);
  }
  return { data: { attributes: { ohlcv_list: list.reverse() } } };
}

async function withRound(): Promise<Repo> {
  const repo = createRepo(await createTestDb());
  await repo.upsertArenaRound(T, {
    tokens: roundTokens,
    universeHash: universeHash(universe),
    status: "opened",
    roundSig: "sig-round",
  });
  return repo;
}

async function addCalls(repo: Repo, variant: string, tokens = universe.map((u) => u.token)) {
  await repo.insertCalls(
    tokens.map((token, i) => ({
      t: T,
      variant,
      analyst: variant.split(/[+-]/)[0]!,
      memory: variant.endsWith("+mem"),
      token,
      p: 0.25 + i / 10,
      reason: "r",
    })),
  );
}

describe("openArenaRound", () => {
  it("opens a round with the universe in order and its hash", async () => {
    const repo = createRepo(await createTestDb());
    const solana = fakeSolana();
    await openArenaRound(testCtx({ repo, solana, nowSec: T - 900 }), T, universe);
    expect(solana.rounds).toEqual([
      {
        t: T,
        tokens: ["tokA", "tokB", "tokC"],
        pools: ["poolA", "poolB", "poolC"],
        cost: [0.009, 0.01, 0.011],
        universeHashHex: universeHash(universe),
      },
    ]);
    expect(await repo.getArenaRound(T)).toMatchObject({
      tokens: roundTokens,
      status: "opened",
      roundSig: `sig-round-${T}`,
    });
  });

  it("records a failed round and does not throw", async () => {
    const repo = createRepo(await createTestDb());
    const solana = fakeSolana({ failOpenRound: true });
    await openArenaRound(testCtx({ repo, solana, nowSec: T - 900 }), T, universe);
    expect(await repo.getArenaRound(T)).toMatchObject({ status: "failed" });
  });
});

describe("sealArenaEntries", () => {
  it("seals one entry per variant whose calls cover the round", async () => {
    const repo = await withRound();
    await addCalls(repo, "flow+mem");
    await addCalls(repo, "safety-mem");
    const solana = fakeSolana();
    await sealArenaEntries(testCtx({ repo, solana, nowSec: T - 300 }), T, PERIOD);
    expect(solana.entrySeals.map((s) => s.team)).toEqual(["flow+mem", "safety-mem"]);
    const [flow] = await repo.arenaEntriesFor(T);
    expect(flow).toMatchObject({ team: "flow+mem", ps: [2500, 3500, 4500], status: "sealed" });
    const entrant = await solana.teamEntrant("flow+mem");
    expect(flow!.commitment).toBe(
      entryCommitment({
        t: T,
        entrant: address(entrant),
        ps: [2500, 3500, 4500],
        saltHex: flow!.saltHex,
      }),
    );
    expect(solana.entrySeals[0]).toEqual({
      team: "flow+mem",
      t: T,
      commitmentHex: flow!.commitment,
      period: PERIOD,
    });
  });

  it("enters the example team with the published momentum rule on CoinGecko candles", async () => {
    const repo = await withRound();
    const candles = (last: number) => ({
      data: {
        attributes: {
          ohlcv_list: Array.from({ length: 31 }, (_, i) => {
            const close = i === 0 ? last : 1;
            return [T - 900 - 60 * i, close, close, close, close, 5];
          }),
        },
      },
    });
    const bodies = { poolA: candles(1.02), poolB: candles(0.99), poolC: candles(1) };
    const cg = fakeCoinGecko(
      Object.fromEntries(Object.entries(bodies).map(([pool, b]) => [candlesPath(pool), b])),
    );
    const solana = fakeSolana();
    await sealArenaEntries(testCtx({ repo, cg, solana, nowSec: T - 300 }), T, PERIOD);
    const entry = (await repo.arenaEntriesFor(T)).find((e) => e.team === "example-momentum");
    expect(entry?.ps).toEqual(momentumPs(Object.values(bodies)));
    expect(entry?.ps).toEqual([6000, 4500, 5000]);
    expect(solana.entrySeals.map((e) => e.team)).toEqual(["example-momentum"]);
  });

  it("still seals the other teams when CoinGecko throws for the example team", async () => {
    const repo = await withRound();
    await addCalls(repo, "flow+mem");
    const cg = fakeCoinGecko({});
    cg.get = async () => {
      throw new Error("fetch failed");
    };
    const solana = fakeSolana();
    await sealArenaEntries(testCtx({ repo, cg, solana, nowSec: T - 300 }), T, PERIOD);
    expect(solana.entrySeals.map((e) => e.team)).toEqual(["flow+mem"]);
  });

  it("skips a variant that lacks a call for a round token", async () => {
    const repo = await withRound();
    await addCalls(repo, "flow+mem", ["tokA", "tokB"]);
    const solana = fakeSolana();
    await sealArenaEntries(testCtx({ repo, solana, nowSec: T - 300 }), T, PERIOD);
    expect(solana.entrySeals).toEqual([]);
    expect(await repo.arenaEntriesFor(T)).toEqual([]);
  });

  it("stores salt and ps before sending the seal", async () => {
    const repo = await withRound();
    await addCalls(repo, "flow+mem");
    const seen: unknown[] = [];
    const solana = fakeSolana({
      beforeSealEntry: async () => {
        seen.push(...(await repo.arenaEntriesFor(T)).map((e) => [e.saltHex.length, e.ps]));
      },
    });
    await sealArenaEntries(testCtx({ repo, solana, nowSec: T - 300 }), T, PERIOD);
    expect(seen).toEqual([[64, [2500, 3500, 4500]]]);
  });

  it("keeps the first salt when the step runs again", async () => {
    const repo = await withRound();
    await addCalls(repo, "flow+mem");
    const solana = fakeSolana();
    await sealArenaEntries(testCtx({ repo, solana, nowSec: T - 300 }), T, PERIOD);
    const first = (await repo.arenaEntriesFor(T))[0]!.saltHex;
    await repo.updateArenaEntry(T, "flow+mem", { status: "pending" });
    await sealArenaEntries(testCtx({ repo, solana, nowSec: T - 200 }), T, PERIOD);
    expect((await repo.arenaEntriesFor(T))[0]!.saltHex).toBe(first);
    expect(new Set(solana.entrySeals.map((s) => s.commitmentHex)).size).toBe(1);
  });

  it("sends nothing in the last minute before T", async () => {
    const repo = await withRound();
    await addCalls(repo, "flow+mem");
    const solana = fakeSolana();
    await sealArenaEntries(testCtx({ repo, solana, nowSec: T - 60 }), T, PERIOD);
    expect(solana.entrySeals).toEqual([]);
  });
});

describe("postArenaOutcomes", () => {
  const settled = async (repo: Repo) => {
    await repo.insertOutcomes([
      {
        t: T,
        token: "tokA",
        pool: "poolA",
        c: 0.009,
        entry: 1,
        exit: 1.02,
        ret: 0.02,
        y: 1,
        void: false,
        missingMinutes: 0,
        reason: null,
      },
      {
        t: T,
        token: "tokB",
        pool: "poolB",
        c: 0.01,
        entry: 1,
        exit: 0,
        ret: -1,
        y: 0,
        void: false,
        missingMinutes: 0,
        reason: null,
      },
      {
        t: T,
        token: "tokC",
        pool: "poolC",
        c: 0.011,
        entry: null,
        exit: null,
        ret: null,
        y: null,
        void: true,
        missingMinutes: 61,
        reason: "entry",
      },
    ]);
    await repo.insertSnapshots(
      ["tokA", "tokB", "tokC"].map((token) => ({
        t: T,
        token,
        kind: "settle",
        path: settlePath(`pool-${token}`, T),
        fetchedAt: T + 3900,
        status: 200,
        bodySha256: `sha-${token}`,
        body: "{}",
      })),
    );
  };

  it("posts outcomes from the stored rows after T+65′, a bad price as void", async () => {
    const repo = await withRound();
    await settled(repo);
    const solana = fakeSolana();
    await postArenaOutcomes(testCtx({ repo, solana, nowSec: T + 65 * 60 }), T);
    expect(solana.outcomesPosted).toEqual([
      {
        t: T,
        entry: [1, 0, 0],
        exit: [1.02, 0, 0],
        voidMask: 0b110,
        candlesHashHex: expect.stringMatching(/^[0-9a-f]{64}$/),
      },
    ]);
    expect(await repo.getArenaRound(T)).toMatchObject({
      status: "posted",
      outcomesSig: `sig-outcomes-${T}`,
      candlesHash: solana.outcomesPosted[0]!.candlesHashHex,
    });
  });

  const failedRound = async () => {
    const repo = await withRound();
    await repo.upsertArenaRound(T, {
      tokens: roundTokens,
      universeHash: universeHash(universe),
      status: "failed",
      roundSig: null,
      error: "confirmation lost",
    });
    await settled(repo);
    return repo;
  };

  it("posts the outcomes of a round that landed after its open was recorded as failed", async () => {
    const repo = await failedRound();
    const solana = fakeSolana({ chainRoundHash: universeHash(universe) });
    await postArenaOutcomes(testCtx({ repo, solana, nowSec: T + 65 * 60 }), T);
    expect(solana.outcomesPosted).toHaveLength(1);
    expect(await repo.getArenaRound(T)).toMatchObject({ status: "posted", error: null });
  });

  it("leaves a failed round alone when the chain has no round, or another universe, for it", async () => {
    for (const chainRoundHash of [undefined, "ff".repeat(32)]) {
      const repo = await failedRound();
      const solana = fakeSolana({ chainRoundHash });
      await postArenaOutcomes(testCtx({ repo, solana, nowSec: T + 65 * 60 }), T);
      expect(solana.outcomesPosted).toEqual([]);
      expect(await repo.getArenaRound(T)).toMatchObject({ status: "failed" });
    }
  });

  it("waits for T+65′, and for stepSettle when the batch is committed", async () => {
    const repo = await withRound();
    const solana = fakeSolana();
    await postArenaOutcomes(testCtx({ repo, solana, nowSec: T + 64 * 60 }), T);
    for (const status of ["universe", "snapshot", "analyzed", "committed"] as const)
      await repo.upsertBatch(T, { status });
    await postArenaOutcomes(testCtx({ repo, solana, nowSec: T + 65 * 60 }), T);
    expect(solana.outcomesPosted).toEqual([]);
  });

  it("settles and posts on its own when the batch was missed", async () => {
    const repo = await withRound();
    await repo.upsertBatch(T, { status: "missed" });
    const cg = fakeCoinGecko({
      [settlePath("poolA", T)]: candles(1.02),
      [settlePath("poolB", T)]: candles(1.0),
      [settlePath("poolC", T)]: candles(0.95),
    });
    const solana = fakeSolana();
    await postArenaOutcomes(testCtx({ repo, cg, solana, nowSec: T + 65 * 60 }), T);
    expect(solana.outcomesPosted[0]).toMatchObject({
      entry: [1, 1, 1],
      exit: [1.02, 1, 0.95],
      voidMask: 0,
    });
    expect((await repo.outcomesFor(T)).length).toBe(3);
  });
});

describe("reveals and forfeits", () => {
  async function sealedAndPosted() {
    const repo = await withRound();
    await addCalls(repo, "flow+mem");
    const solana = fakeSolana();
    await sealArenaEntries(testCtx({ repo, solana, nowSec: T - 300 }), T, PERIOD);
    await repo.upsertArenaRound(T, { status: "posted", outcomesSig: "sig-o" });
    return { repo, solana };
  }

  it("reveals each sealed entry after outcomes and marks it revealed, once", async () => {
    const { repo, solana } = await sealedAndPosted();
    const ctx = testCtx({ repo, solana, nowSec: T + 66 * 60 });
    await revealArenaEntries(ctx, T);
    await revealArenaEntries(ctx, T);
    const [entry] = await repo.arenaEntriesFor(T);
    expect(solana.reveals).toEqual([
      { team: "flow+mem", t: T, ps: [2500, 3500, 4500], saltHex: entry!.saltHex },
    ]);
    expect(entry).toMatchObject({ status: "revealed", revealSig: `sig-reveal-flow+mem-${T}` });
  });

  it("also reveals an entry whose seal landed but whose status was never saved", async () => {
    const { repo, solana } = await sealedAndPosted();
    await repo.updateArenaEntry(T, "flow+mem", { status: "pending", sealSig: null });
    await revealArenaEntries(testCtx({ repo, solana, nowSec: T + 66 * 60 }), T);
    expect(solana.reveals.map((r) => r.team)).toEqual(["flow+mem"]);
    expect((await repo.arenaEntriesFor(T))[0]?.status).toBe("revealed");
  });

  it("keeps the round open when a forfeit fails, to try again", async () => {
    const { repo, solana } = await sealedAndPosted();
    solana.unrevealed.set(T, [
      { seal: fakeAddress("s"), entrant: fakeAddress("e"), period: fakeAddress("p") },
    ]);
    solana.forfeit = async () => {
      throw new Error("below the committer's reserve");
    };
    const later = (await repo.getArenaRound(T))!.updatedAt.getTime() / 1000 + 86_400 + 301;
    await forfeitDue(testCtx({ repo, solana, nowSec: later }), later);
    expect((await repo.getArenaRound(T))?.status).toBe("posted");
  });

  it("forfeits unrevealed outside seals after the window and closes the round", async () => {
    const { repo, solana } = await sealedAndPosted();
    const outside = {
      seal: fakeAddress("seal"),
      entrant: fakeAddress("team"),
      period: fakeAddress("p"),
    };
    solana.unrevealed.set(T, [outside]);
    const postedAt = (await repo.getArenaRound(T))!.updatedAt.getTime() / 1000;
    await forfeitDue(testCtx({ repo, solana, nowSec: postedAt + 86_400 }), postedAt + 86_400);
    expect(solana.forfeits).toEqual([]);
    const later = postedAt + 86_400 + 301;
    await forfeitDue(testCtx({ repo, solana, nowSec: later }), later);
    await forfeitDue(testCtx({ repo, solana, nowSec: later }), later);
    expect(solana.forfeits).toEqual([{ ...outside, t: T }]);
    expect((await repo.getArenaRound(T))?.status).toBe("closed");
  });
});
