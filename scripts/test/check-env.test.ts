import { describe, expect, it } from "vitest";
import { checkEnv, parseEnvFile } from "../check-env.mjs";

describe("checkEnv", () => {
  it("names each missing required variable of a part, and never its value", () => {
    const out = checkEnv({ COINGECKO_API_KEY: "cg-secret", DATABASE_URL: "" }, ["worker"]);
    expect(out.ok).toBe(false);
    expect(out.lines.join("\n")).toMatch(/missing DATABASE_URL/);
    expect(out.lines.join("\n")).toMatch(/missing COMMITTER_SECRET/);
    expect(out.lines.join("\n")).not.toMatch(/cg-secret/);
  });

  it("passes a part whose required variables are set, and lists unset optional ones as notes", () => {
    const out = checkEnv({ AGENT_SECRET: "x", COINGECKO_API_KEY: "y" }, ["agent"]);
    expect(out.ok).toBe(true);
    expect(out.lines.join("\n")).toMatch(/optional STRATEGY/);
  });

  it("checks every part when none is named", () => {
    const out = checkEnv({}, []);
    expect(out.lines.some((l) => l.startsWith("worker"))).toBe(true);
    expect(out.lines.some((l) => l.startsWith("web"))).toBe(true);
    expect(out.lines.some((l) => l.startsWith("agent"))).toBe(true);
  });

  it("refuses a part it doesn't know", () => {
    expect(() => checkEnv({}, ["bot"])).toThrow(/worker, web or agent/);
  });
});

describe("parseEnvFile", () => {
  it("reads KEY=value lines, strips quotes, and skips comments and blanks", () => {
    expect(parseEnvFile('# note\nA=1\n\nB="two"\nC=\n')).toEqual({ A: "1", B: "two", C: "" });
  });
});
