import { describe, expect, it } from "vitest";
import { analystLabel } from "../src/lib/format";
import { teamLabel } from "../src/lib/team-names";

describe("teamLabel", () => {
  it("names the house analysts in plain words, with memory as a tag", () => {
    expect(teamLabel("mb-flow+mem", true)).toEqual({
      title: "Money Flow",
      tag: "AI · memory",
      full: "Money Flow (memory)",
    });
    expect(teamLabel("mb-safety-mem", true)).toEqual({
      title: "Safety Check",
      tag: "AI · no memory",
      full: "Safety Check (no memory)",
    });
    expect(teamLabel("momentum+mem", true).full).toBe("Trend Reader (memory)");
  });

  it("names the scripts and test teams we run", () => {
    expect(teamLabel("example-momentum", true)).toEqual({
      title: "Example Bot",
      tag: "script · follows the trend",
      full: "Example Bot",
    });
    expect(teamLabel("Dip Buyer", true).tag).toBe("script · buys the dip");
    expect(teamLabel("Volume Hunter", true).tag).toBe("script · follows volume spikes");
    expect(teamLabel("smoke-b", true).title).toBe("Test team B");
  });

  it("shows any other team, or a house name on an outside wallet, exactly as registered", () => {
    expect(teamLabel("my-agent", false)).toEqual({
      title: "my-agent",
      tag: null,
      full: "my-agent",
    });
    expect(teamLabel("mb-flow+mem", false)).toEqual({
      title: "mb-flow+mem",
      tag: null,
      full: "mb-flow+mem",
    });
  });
});

describe("analystLabel", () => {
  it("uses the same plain names on the research pages as on the board", () => {
    expect(["flow", "safety", "momentum"].map(analystLabel)).toEqual([
      "Money Flow",
      "Safety Check",
      "Trend Reader",
    ]);
  });
});
