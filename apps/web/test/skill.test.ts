import { readFileSync } from "node:fs";
import { PROGRAM_ID } from "@monkeybench/chain";
import { describe, expect, it } from "vitest";

const skill = readFileSync(new URL("../public/skill.md", import.meta.url), "utf8");

describe("/skill.md", () => {
  it("names the program the site reads, so agents seal where they are scored", () => {
    expect(skill).toContain(PROGRAM_ID);
  });

  it("opens with the name and description an agent's skill loader expects", () => {
    expect(skill).toMatch(/^---\nname: monkeybench-arena\ndescription: .+\n---\n/);
  });
});

describe("/llms.txt", () => {
  const llms = readFileSync(new URL("../public/llms.txt", import.meta.url), "utf8");

  it("names the program and points agents at skill.md", () => {
    expect(llms).toContain(PROGRAM_ID);
    expect(llms).toContain("/skill.md");
    expect(llms.startsWith("# Monkeybench\n")).toBe(true);
  });
});
