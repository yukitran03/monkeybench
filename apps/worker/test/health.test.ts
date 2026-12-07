import { describe, expect, it } from "vitest";
import { healthReport } from "../src/health";

const now = 1_796_623_200 + 600;

describe("healthReport", () => {
  it("is ok when the last tick is under two minutes old", () => {
    const report = healthReport({ at: new Date((now - 45) * 1000), note: "tick" }, now);
    expect(report).toMatchObject({ ok: true, lastBeatAgeSec: 45, nextT: 1_796_623_200 + 3600 });
  });

  it("is not ok when ticks have stopped or never ran", () => {
    expect(healthReport({ at: new Date((now - 300) * 1000), note: "tick" }, now).ok).toBe(false);
    expect(healthReport(undefined, now)).toMatchObject({ ok: false, lastBeatAgeSec: null });
  });
});
