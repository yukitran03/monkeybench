import { canonicalJson, sha256Hex, type UniverseEntry } from "@monkeybench/core";
import { z } from "zod";
import type { Ctx } from "../ctx";

const ANALYSTS = ["flow", "safety", "momentum"] as const;
const MAX_LESSON = 280;

/** Frozen with the analyst prompts (it is part of what the memory variants learn from). */
export const LESSON_PROMPT = `You are an analyst in Monkeybench. One hour ago you made probability calls; the outcomes are now known (y = 1 means the token beat its cost threshold c over the hour, void calls are not scored).

Write at most one lesson that would have made these calls better calibrated, or null if there is nothing general to learn. The lesson must be a general rule about the features you read, not a fact about one token. At most ${MAX_LESSON} characters. Do not repeat a lesson you already have.`;

const LessonSchema = z.object({ lesson: z.string().nullable() });

/**
 * After an hour settles, each memory variant reviews its own calls against the outcomes and may
 * write one lesson. Memory-off twins never write or read lessons. A failed request skips that
 * analyst's lesson for the hour; the hour still finishes.
 */
export async function stepLessons(ctx: Ctx, T: number): Promise<void> {
  const batch = await ctx.repo.getBatch(T);
  if (batch?.status !== "settled") return;
  const symbols = new Map(
    ((batch.universe ?? []) as UniverseEntry[]).map((e) => [e.token, e.symbol]),
  );
  const outcomes = new Map((await ctx.repo.outcomesFor(T)).map((o) => [o.token, o]));
  const calls = await ctx.repo.callsFor(T);
  const now = new Date(ctx.clock.nowSec() * 1000);

  for (const analyst of ANALYSTS) {
    const own = calls.filter((c) => c.analyst === analyst && c.memory);
    if (own.length === 0) continue;
    const current = (await ctx.repo.lessonsBefore(analyst, now)).map((l) => l.text);
    const user = canonicalJson({
      task: "lesson",
      analyst,
      window_start_utc: new Date(T * 1000).toISOString(),
      current_lessons: current,
      calls: own.map((c) => {
        const o = outcomes.get(c.token);
        return {
          symbol: symbols.get(c.token) ?? c.token,
          p: c.p,
          reason: c.reason,
          y: o?.y ?? null,
          ret: o?.ret ?? null,
          c: o?.c ?? null,
          void: o?.void ?? true,
        };
      }),
    });
    try {
      const parsed = LessonSchema.safeParse(
        await ctx.provider.callJson(LESSON_PROMPT, user, LessonSchema),
      );
      const text = parsed.success ? parsed.data.lesson?.trim().slice(0, MAX_LESSON) : undefined;
      if (text)
        await ctx.repo.insertLesson({
          analyst,
          createdAt: now,
          text,
          hash: sha256Hex(text),
          sourceT: T,
        });
    } catch (error) {
      console.error(
        `lesson for ${analyst} at ${T} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  await ctx.repo.upsertBatch(T, { status: "lessoned" });
}
