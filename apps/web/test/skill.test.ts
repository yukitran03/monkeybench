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
