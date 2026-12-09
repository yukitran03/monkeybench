import { beforeEach, describe, expect, it } from "vitest";
import { createRepo, type Repo } from "../src/index";
import { createTestDb } from "../src/migrate";

let repo: Repo;

beforeEach(async () => {
  repo = createRepo(await createTestDb());
});

describe("upsertBatch", () => {
  it("creates a batch and moves its status forward", async () => {
    await repo.upsertBatch(1000, { status: "pending" });
    await repo.upsertBatch(1000, { status: "universe", universe: [{ token: "x" }] });
    const batch = await repo.getBatch(1000);
    expect(batch?.status).toBe("universe");
    expect(batch?.universe).toEqual([{ token: "x" }]);
  });

  it("refuses to move a committed batch back to analyzed and keeps it committed", async () => {
    for (const status of ["pending", "universe", "snapshot", "analyzed", "committed"] as const) {
      await repo.upsertBatch(2000, { status });
    }
    await expect(repo.upsertBatch(2000, { status: "analyzed" })).rejects.toThrow(/transition/);
    expect((await repo.getBatch(2000))?.status).toBe("committed");
  });

  it("never marks a committed batch missed", async () => {
    for (const status of ["pending", "universe", "snapshot", "analyzed", "committed"] as const) {
      await repo.upsertBatch(3000, { status });
    }
    await expect(repo.upsertBatch(3000, { status: "missed" })).rejects.toThrow(/transition/);
  });

  it("lets a batch before commit become missed", async () => {
    await repo.upsertBatch(4000, { status: "pending" });
    await repo.upsertBatch(4000, { status: "analyzed" }).catch(() => undefined);
    await repo.upsertBatch(4000, { status: "missed", error: "late" });
    expect((await repo.getBatch(4000))?.status).toBe("missed");
  });
});

describe("lessonsBefore", () => {
  it("excludes a lesson created after the given time", async () => {
    const at = new Date("2026-12-08T10:00:00.000Z");
    await repo.insertLesson({
      analyst: "flow",
      createdAt: new Date(at.getTime() - 1),
      text: "a",
      hash: "h1",
      sourceT: 1,
    });
    await repo.insertLesson({
      analyst: "flow",
      createdAt: new Date(at.getTime() + 1),
      text: "b",
      hash: "h2",
      sourceT: 2,
    });
    await repo.insertLesson({
      analyst: "safety",
      createdAt: new Date(at.getTime() - 1),
      text: "c",
      hash: "h3",
      sourceT: 1,
    });
    expect((await repo.lessonsBefore("flow", at)).map((l) => l.text)).toEqual(["a"]);
  });
});

describe("insertCalls", () => {
  it("rejects a duplicate (t, variant, token)", async () => {
    const call = {
      t: 5000,
      variant: "flow+mem",
      analyst: "flow",
      memory: true,
      token: "x",
      p: 0.6,
      reason: "r",
    };
    await repo.insertCalls([call]);
    await expect(repo.insertCalls([call])).rejects.toThrow();
  });
});

describe("beat", () => {
  it("records the last heartbeat", async () => {
    await repo.beat("tick");
    await repo.beat("tick again");
    expect((await repo.lastBeat())?.note).toBe("tick again");
  });
});

describe("latestInfo", () => {
  it("pruning keeps token info and pool bodies, which the site needs for names and prices", async () => {
    const base = "/onchain/networks/solana";
    const row = { t: 1, token: "tok", kind: "flow", status: 200, bodySha256: "h", fetchedAt: 1 };
    await repo.insertSnapshots([
      { ...row, path: `${base}/tokens/tok/info`, body: "info" },
      { ...row, path: `${base}/pools/pA`, body: "pool" },
      { ...row, path: `${base}/pools/pA/trades`, body: "trades" },
      { ...row, path: `${base}/pools/pA/ohlcv/minute?aggregate=1&limit=120`, body: "candles" },
    ]);
    await repo.pruneSnapshotBodies(2);
    const bodies = Object.fromEntries(
      (await repo.snapshotsFor(1)).map((r) => [r.path.slice(base.length), r.body]),
    );
    expect(bodies).toEqual({
      "/tokens/tok/info": "info",
      "/pools/pA": "pool",
      "/pools/pA/trades": "",
      "/pools/pA/ohlcv/minute?aggregate=1&limit=120": "",
    });
  });

  it("returns the newest 200 info body fetched since the cutoff", async () => {
    const row = { t: 1, token: "tok", kind: "info", path: "/p", status: 200, bodySha256: "h" };
    await repo.insertSnapshots([
      { ...row, fetchedAt: 100, body: '{"v":1}' },
      { ...row, fetchedAt: 200, body: '{"v":2}' },
      { ...row, fetchedAt: 300, status: 500, body: "err" },
    ]);
    expect(await repo.latestInfo("tok", 150)).toEqual({ v: 2 });
    expect(await repo.latestInfo("tok", 250)).toBeUndefined();
    expect(await repo.latestInfo("other", 0)).toBeUndefined();
  });

  it("skips info bodies that an older prune emptied", async () => {
    const row = { t: 1, token: "tok", kind: "info", path: "/p", status: 200, bodySha256: "h" };
    await repo.insertSnapshots([
      { ...row, fetchedAt: 100, body: '{"v":1}' },
      { ...row, t: 2, fetchedAt: 200, body: "" },
    ]);
    expect(await repo.latestInfo("tok", 0)).toEqual({ v: 1 });
    expect(await repo.latestInfo("tok", 150)).toBeUndefined();
  });
});

describe("callsFor", () => {
  it("returns an hour's calls ordered by variant and token", async () => {
    const base = { analyst: "flow", memory: true, p: 0.5, reason: "r" };
    await repo.insertCalls([
      { ...base, t: 7000, variant: "flow-mem", token: "b" },
      { ...base, t: 7000, variant: "flow+mem", token: "b" },
      { ...base, t: 7000, variant: "flow+mem", token: "a" },
      { ...base, t: 7001, variant: "flow+mem", token: "a" },
    ]);
    const calls = await repo.callsFor(7000);
    expect(calls.map((c) => `${c.variant}/${c.token}`)).toEqual([
      "flow+mem/a",
      "flow+mem/b",
      "flow-mem/b",
    ]);
  });
});

describe("periods", () => {
  it("creates a period and returns the latest one", async () => {
    expect(await repo.currentPeriod()).toBeUndefined();
    const first = await repo.createPeriod({ configHash: "h1", official: false });
    const second = await repo.createPeriod({ configHash: "h2", official: true, startT: 3600 });
    expect(first.id).not.toBe(second.id);
    expect(await repo.currentPeriod()).toMatchObject({
      configHash: "h2",
      official: true,
      startT: 3600,
    });
  });
});

describe("period lookups", () => {
  it("finds a period by id and the period an hour belongs to", async () => {
    const legacy = await repo.createPeriod({ configHash: "h0", official: false });
    const a = await repo.createPeriod({ configHash: "h1", official: false, startT: 7200 });
    const b = await repo.createPeriod({ configHash: "h1", official: true, startT: 14400 });
    expect((await repo.getPeriod(a.id))?.configHash).toBe("h1");
    expect(await repo.getPeriod(9999)).toBeUndefined();
    expect((await repo.periodForHour(3600))?.id).toBe(legacy.id);
    expect((await repo.periodForHour(10800))?.id).toBe(a.id);
    expect((await repo.periodForHour(14400))?.id).toBe(b.id);
  });
});

describe("batchesWithStatus", () => {
  it("lists batches in the given states, oldest first", async () => {
    await repo.upsertBatch(9000, { status: "pending" });
    await repo.upsertBatch(5400, { status: "pending" });
    await repo.upsertBatch(5400, { status: "universe" });
    await repo.upsertBatch(1800, { status: "pending" });
    await repo.upsertBatch(1800, { status: "skipped" });
    const open = await repo.batchesWithStatus(["pending", "universe"]);
    expect(open.map((b) => b.t)).toEqual([5400, 9000]);
  });
});

describe("pruneSnapshotBodies", () => {
  it("empties bodies of old hours and keeps their hashes", async () => {
    const row = {
      token: "tok",
      kind: "flow",
      path: "/p",
      fetchedAt: 1,
      status: 200,
      bodySha256: "h",
      body: "big body",
    };
    await repo.insertSnapshots([
      { ...row, t: 1000 },
      { ...row, t: 5000 },
    ]);
    await repo.pruneSnapshotBodies(3000);
    const old = await repo.snapshotsFor(1000);
    const recent = await repo.snapshotsFor(5000);
    expect(old[0]).toMatchObject({ body: "", bodySha256: "h" });
    expect(recent[0]?.body).toBe("big body");
  });
});

describe("outcomesFor", () => {
  it("returns an hour's outcomes by token", async () => {
    const base = {
      pool: "p",
      entry: 1,
      exit: 1.1,
      ret: 0.1,
      c: 0.01,
      y: 1,
      void: false,
      missingMinutes: 0,
      reason: null,
    };
    await repo.insertOutcomes([
      { ...base, t: 8000, token: "b" },
      { ...base, t: 8000, token: "a" },
      { ...base, t: 8001, token: "a" },
    ]);
    expect((await repo.outcomesFor(8000)).map((o) => o.token)).toEqual(["a", "b"]);
  });
});

describe("recentBatches", () => {
  it("lists the newest hours first, up to the limit", async () => {
    for (const t of [3600, 7200, 10800]) await repo.upsertBatch(t, { status: "pending" });
    expect((await repo.recentBatches(2)).map((b) => b.t)).toEqual([10800, 7200]);
  });

  it("skips the newest `offset` hours, for the later pages", async () => {
    for (const t of [3600, 7200, 10800]) await repo.upsertBatch(t, { status: "pending" });
    expect((await repo.recentBatches(2, 2)).map((b) => b.t)).toEqual([3600]);
  });
});

describe("countBatches", () => {
  it("counts every hour on record", async () => {
    expect(await repo.countBatches()).toBe(0);
    for (const t of [3600, 7200, 10800]) await repo.upsertBatch(t, { status: "pending" });
    expect(await repo.countBatches()).toBe(3);
  });
});
