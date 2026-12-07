import { beforeEach, describe, expect, it } from "vitest";
import { createRepo, type Repo } from "../src/index";
import { createTestDb } from "../src/migrate";

let repo: Repo;

beforeEach(async () => {
  repo = createRepo(await createTestDb());
});

const tokens = [{ token: "tok", pool: "pool", c: 0.005 }];

describe("arena rounds", () => {
  it("move through opened → posted → closed", async () => {
    await repo.upsertArenaRound(3600, {
      tokens,
      universeHash: "u",
      status: "opened",
      roundSig: "s1",
    });
    await repo.upsertArenaRound(3600, { status: "posted", outcomesSig: "s2", candlesHash: "c" });
    expect(await repo.getArenaRound(3600)).toMatchObject({
      t: 3600,
      tokens,
      universeHash: "u",
      roundSig: "s1",
      outcomesSig: "s2",
      candlesHash: "c",
      status: "posted",
    });
    await repo.upsertArenaRound(3600, { status: "closed" });
    expect((await repo.arenaRoundsWithStatus(["posted"])).map((r) => r.t)).toEqual([]);
    expect((await repo.arenaRoundsWithStatus(["closed"])).map((r) => r.t)).toEqual([3600]);
  });

  it("needs tokens and a hash to be created", async () => {
    await expect(repo.upsertArenaRound(7200, { status: "posted" })).rejects.toThrow();
  });
});

describe("arena entries", () => {
  const row = {
    t: 3600,
    team: "flow+mem",
    authority: "auth",
    ps: [5000, 7000],
    saltHex: "07".repeat(32),
    commitment: "c".repeat(64),
    periodConfigHash: "cfg",
    periodStartT: 0,
    status: "pending" as const,
  };

  it("keeps the first row when a duplicate comes, so a salt is never overwritten", async () => {
    await repo.insertArenaEntry(row);
    await repo.insertArenaEntry({ ...row, saltHex: "08".repeat(32) });
    const [entry] = await repo.arenaEntriesFor(3600);
    expect(entry?.saltHex).toBe("07".repeat(32));
    expect(entry?.ps).toEqual([5000, 7000]);
  });

  it("returns only the asked statuses", async () => {
    await repo.insertArenaEntry(row);
    await repo.insertArenaEntry({ ...row, team: "flow-mem" });
    await repo.updateArenaEntry(3600, "flow-mem", { status: "sealed", sealSig: "sig" });
    const sealed = await repo.arenaEntriesWithStatus(["sealed"]);
    expect(sealed.map((e) => [e.team, e.sealSig])).toEqual([["flow-mem", "sig"]]);
    expect((await repo.arenaEntriesWithStatus(["pending"])).map((e) => e.team)).toEqual([
      "flow+mem",
    ]);
  });
});
