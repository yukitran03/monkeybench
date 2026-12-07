import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Railway upload", () => {
  it("leaves out the Rust program, so the worker builds as a Node app", () => {
    const ignored = readFileSync(new URL("../../../.railwayignore", import.meta.url), "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim());
    for (const path of ["Cargo.toml", "Cargo.lock", "Anchor.toml", "programs/", "target/"])
      expect(ignored).toContain(path);
  });
});
