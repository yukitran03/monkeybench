import { createRepo } from "../src/index";
import { createTestDb } from "../src/migrate";
import { describe, expect, it } from "vitest";
import { scoreRows } from "../src/index";

const T = 1_796_623_200;

describe("scoreRows", () => {
  it("gives one row per variant and token, marking missed variants and void tokens", async () => {
    const repo = createRepo(await createTestDb());
    const period = await repo.createPeriod({ configHash: "h", official: false });
    for (const status of ["universe", "snapshot", "analyzed", "committed"] as const)
      await repo.upsertBatch(T, { status });
    await repo.upsertBatch(T, {
      status: "settled",
      periodId: period.id,
      memoSig: "sig-1",
      universe: [
        { token: "a", symbol: "A", pool: "pa", reserveUsd: 1e5, c: 0.009, rank: 1 },
        { token: "b", symbol: "B", pool: "pb", reserveUsd: 1e5, c: 0.009, rank: 2 },
      ],
    });
    const present = ["flow+mem", "flow-mem", "safety+mem", "safety-mem", "momentum-mem"];
    await repo.insertCalls(
      present.flatMap((variant) =>
        ["a", "b"].map((token) => ({
          t: T,
          variant,
          analyst: variant.split(/[+-]/)[0]!,
          memory: variant.endsWith("+mem"),
          token,
          p: 0.4,
          reason: "r",
        })),
      ),
    );
    const outcome = { t: T, pool: "p", entry: 1, exit: 1, ret: 0, c: 0.009, missingMinutes: 0 };
    await repo.insertOutcomes([
      { ...outcome, token: "a", y: 0, void: false, reason: null },
      { ...outcome, token: "b", y: null, void: true, reason: "gaps" },
    ]);

    const rows = await scoreRows(repo, period.id);
    expect(rows).toHaveLength(6 * 2);
    expect(
      rows
        .filter((r) => r.missed)
        .map((r) => `${r.variant}/${r.token}`)
        .sort(),
    ).toEqual(["momentum+mem/a", "momentum+mem/b"]);
    expect(rows.filter((r) => r.void)).toHaveLength(6);
    expect(rows.find((r) => r.variant === "flow+mem" && r.token === "a")).toMatchObject({
      memoSig: "sig-1",
      analyst: "flow",
      memory: true,
      p: 0.4,
      y: 0,
    });
  });
});
