import { createRepo, type Repo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { describe, expect, it } from "vitest";
import type { Provider } from "../src/ctx";
import { stepLessons } from "../src/steps/lessons";
import { testCtx } from "./helpers";

const T = 1_796_623_200;

async function settledHour(repo: Repo): Promise<void> {
  for (const status of ["universe", "snapshot", "analyzed", "committed"] as const)
    await repo.upsertBatch(T, { status });
  await repo.upsertBatch(T, {
    status: "settled",
    universe: [{ token: "tokA", symbol: "AAA", pool: "poolA", reserveUsd: 1e5, c: 0.009, rank: 1 }],
  });
  const variants = [
    "flow+mem",
    "flow-mem",
    "safety+mem",
    "safety-mem",
    "momentum+mem",
    "momentum-mem",
  ];
  await repo.insertCalls(
    variants.map((variant) => ({
      t: T,
      variant,
      analyst: variant.split(/[+-]/)[0]!,
      memory: variant.endsWith("+mem"),
      token: "tokA",
      p: 0.7,
      reason: "r",
    })),
  );
  await repo.insertOutcomes([
    {
      t: T,
      token: "tokA",
      pool: "poolA",
      entry: 1,
      exit: 0.98,
      ret: -0.02,
      c: 0.009,
      y: 0,
      void: false,
      missingMinutes: 0,
      reason: null,
    },
  ]);
}

/** Writes a lesson naming the analyst it was asked for; records every request. */
function recordingProvider(lesson: string | null): Provider & { users: string[] } {
  const provider = {
    name: "fake" as const,
    users: [] as string[],
    async callJson(_system: string, user: string) {
      provider.users.push(user);
      return { lesson };
    },
  };
  return provider;
}

describe("stepLessons", () => {
  it("asks only the three memory variants and stores their lessons", async () => {
    const repo = createRepo(await createTestDb());
    await settledHour(repo);
    const provider = recordingProvider("high p on falling tokens was overconfident");
    await stepLessons(testCtx({ repo, provider, nowSec: T + 66 * 60 }), T);

    expect(provider.users).toHaveLength(3);
    for (const analyst of ["flow", "safety", "momentum"]) {
      const lessons = await repo.lessonsBefore(analyst, new Date((T + 67 * 60) * 1000));
      expect(lessons.map((l) => [l.text, l.sourceT])).toEqual([
        ["high p on falling tokens was overconfident", T],
      ]);
    }
    expect((await repo.getBatch(T))?.status).toBe("lessoned");
  });

  it("stores nothing for a null lesson and still finishes the hour", async () => {
    const repo = createRepo(await createTestDb());
    await settledHour(repo);
    await stepLessons(testCtx({ repo, provider: recordingProvider(null), nowSec: T + 66 * 60 }), T);
    expect(await repo.lessonsBefore("flow", new Date((T + 67 * 60) * 1000))).toEqual([]);
    expect((await repo.getBatch(T))?.status).toBe("lessoned");
  });
});
