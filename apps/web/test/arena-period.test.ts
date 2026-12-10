import { periodPda } from "@monkeybench/chain";
import { createRepo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { describe, expect, it } from "vitest";
import { arenaPeriod } from "../src/lib/arena-data";

const T = 1796896800; // 2026-12-10 10:00 UTC: the new period's first hour in these tests

async function twoPeriods() {
  const repo = createRepo(await createTestDb());
  await repo.createPeriod({ configHash: "aa".repeat(32), official: false, startT: T - 86_400 });
  await repo.createPeriod({ configHash: "bb".repeat(32), official: true, startT: T });
  return repo;
}

describe("arenaPeriod", () => {
  it("keeps showing the period before until the new one's first hour has its outcomes", async () => {
    const period = await arenaPeriod(await twoPeriods(), T + 30 * 60);
    expect(period).toMatchObject({ official: false, startT: T - 86_400 });
    expect(period?.address).toBe(await periodPda("aa".repeat(32), T - 86_400));
  });

  it("switches to the new period once its first hour is settled (T+65′)", async () => {
    expect(await arenaPeriod(await twoPeriods(), T + 66 * 60)).toMatchObject({
      official: true,
      startT: T,
    });
  });

  it("shows a lone new period at once rather than nothing", async () => {
    const repo = createRepo(await createTestDb());
    await repo.createPeriod({ configHash: "bb".repeat(32), official: true, startT: T });
    expect(await arenaPeriod(repo, T + 10 * 60)).toMatchObject({ startT: T });
  });
});
