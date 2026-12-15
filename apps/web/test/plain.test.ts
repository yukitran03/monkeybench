import { describe, expect, it } from "vitest";
import { plainVerdict } from "../src/lib/plain";
import { verdict } from "../src/lib/verdict";

const v = (hours: number, percentile: number | null, missedHours = 0) =>
  verdict({ hours, percentile, missedHours });

describe("plainVerdict: what the record means for someone deciding whether to trust the agent", () => {
  it("Skilled: its calls beat chance, and it is the only verdict the skeptic buyer pays for", () => {
    const p = plainVerdict(v(30, 0.993), { hours: 30, beaten: 993 });
    expect(p.headline).toBe("Its calls beat chance.");
    expect(p.body).toContain("993 of its 1,000 monkeys");
    expect(p.body).toContain("skeptic buyer");
    expect(p.tone).toBe("good");
  });

  it("No edge yet: not proven, says how far from 990, and not to pay on this record", () => {
    const p = plainVerdict(v(104, 0.852), { hours: 104, beaten: 852 });
    expect(p.headline).toBe("Not proven yet.");
    expect(p.body).toContain("852 of its 1,000 monkeys");
    expect(p.body).toContain("990");
    expect(p.body).toMatch(/don't pay/i);
    expect(p.tone).toBe("wait");
  });

  it("Worse than luck: tells you not to follow it", () => {
    const p = plainVerdict(v(40, 0.004), { hours: 40, beaten: 4 });
    expect(p.headline).toBe("Worse than guessing.");
    expect(p.body).toMatch(/don't follow/i);
    expect(p.tone).toBe("bad");
  });

  it("Too early: says how many more hours the record needs", () => {
    const p = plainVerdict(v(9, 0.7), { hours: 9, beaten: 700 });
    expect(p.headline).toBe("Too early to tell.");
    expect(p.body).toContain("9 of the 24");
    expect(p.body).toContain("15 more");
    expect(p.tone).toBe("wait");
  });

  it("Incomplete: an hour was hidden, so the record can't be relied on", () => {
    const p = plainVerdict(v(30, 0.995, 1), { hours: 30, beaten: 995 });
    expect(p.headline).toBe("Its record has a hole.");
    expect(p.body).toMatch(/never showed/i);
    expect(p.tone).toBe("bad");
  });

  it("Incomplete: says how many hours were hidden", () => {
    const p = plainVerdict(v(30, 0.995, 3), { hours: 30, beaten: 995, missedHours: 3 });
    expect(p.body).toContain("for 3 hours and never showed them");
    const one = plainVerdict(v(30, 0.995, 1), { hours: 30, beaten: 995, missedHours: 1 });
    expect(one.body).toContain("for an hour and never showed them");
  });

  it("prints a half monkey as it is", () => {
    const p = plainVerdict(v(104, 0.9895), { hours: 104, beaten: 989.5 });
    expect(p.body).toContain("989.5 of its 1,000 monkeys");
  });

  it("reads 1 hour and 1 more hour in the singular", () => {
    const p = plainVerdict(v(23, 0.6), { hours: 23, beaten: 600 });
    expect(p.body).toContain("1 more hour.");
  });
});
