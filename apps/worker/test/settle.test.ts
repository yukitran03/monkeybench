import { createRepo, type Repo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { describe, expect, it } from "vitest";
import { settlePath, stepSettle } from "../src/steps/settle";
import { fakeCoinGecko, fakeSolana, testCtx } from "./helpers";

const T = 1_796_623_200;
const universe = [
  { token: "up", symbol: "UP", pool: "pool-up", reserveUsd: 100000, c: 0.009, rank: 1 },
  { token: "flat", symbol: "FLAT", pool: "pool-flat", reserveUsd: 100000, c: 0.009, rank: 2 },
  { token: "gone", symbol: "GONE", pool: "pool-gone", reserveUsd: 100000, c: 0.009, rank: 3 },
];

/** CoinGecko minute candles (newest first) from T−5′ to T+60′, close 1.00 then `exit` at T+60′. */
function candles(exit: number) {
  const list: number[][] = [];
  for (let ts = T - 300; ts <= T + 3600; ts += 60) {
    const close = ts === T + 3600 ? exit : 1;
    list.push([ts, close, close, close, close, 50]);
  }
  return { data: { attributes: { ohlcv_list: list.reverse() } } };
}

async function committed(repo: Repo): Promise<void> {
  for (const status of ["universe", "snapshot", "analyzed"] as const)
    await repo.upsertBatch(T, { status });
  await repo.upsertBatch(T, { status: "committed", universe, memoSig: "sig-batch" });
}

describe("stepSettle", () => {
  it("settles each token from its candles and commits the settle proof", async () => {
    const repo = createRepo(await createTestDb());
    await committed(repo);
    const cg = fakeCoinGecko(
      { [settlePath("pool-up", T)]: candles(1.02), [settlePath("pool-flat", T)]: candles(1.005) },
      new Set([settlePath("pool-gone", T)]),
    );
    const solana = fakeSolana();
    await stepSettle(testCtx({ repo, cg, solana, nowSec: T + 65 * 60 }), T, { retryDelayMs: 0 });

    const outcomes = await repo.outcomesFor(T);
    const byToken = Object.fromEntries(outcomes.map((o) => [o.token, o]));
    expect(byToken.up).toMatchObject({ y: 1, void: false });
    expect(byToken.flat).toMatchObject({ y: 0, void: false });
    expect(byToken.gone).toMatchObject({
      y: null,
      void: true,
      reason: "entry",
      missingMinutes: 61,
    });

    const batch = await repo.getBatch(T);
    expect(batch?.status).toBe("settled");
    expect(batch?.settleSig).toBe("sig-1");
    expect(solana.memos).toEqual([`mb1:settle:${T}:${batch?.settleHash}`]);
    expect(solana.settles).toEqual([{ t: T, hashHex: batch?.settleHash }]);
  });

  it("retries the settle transaction up to three times", async () => {
    const repo = createRepo(await createTestDb());
    await committed(repo);
    const cg = fakeCoinGecko({ [settlePath("pool-up", T)]: candles(1.02) });
    const solana = fakeSolana({ failSettles: 2 });
    await stepSettle(testCtx({ repo, cg, solana, nowSec: T + 65 * 60 }), T, { retryDelayMs: 0 });
    expect(solana.attempts.settle).toBe(3);
    expect((await repo.getBatch(T))?.settleSig).toBe("sig-1");
  });

  it("still settles when the settle memo fails", async () => {
    const repo = createRepo(await createTestDb());
    await committed(repo);
    const cg = fakeCoinGecko({ [settlePath("pool-up", T)]: candles(1.02) });
    const failing = fakeSolana({ failSettles: 1000 });
    await stepSettle(testCtx({ repo, cg, solana: failing, nowSec: T + 65 * 60 }), T, {
      retryDelayMs: 0,
    });
    const batch = await repo.getBatch(T);
    expect(batch?.status).toBe("settled");
    expect(batch?.settleSig).toBeNull();
    expect(failing.attempts.settle).toBe(3);
  });
});
