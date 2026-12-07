import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { siteMetadata } from "../src/lib/site";

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pages(path);
    return name === "page.tsx" ? [path] : [];
  });
}

describe("browser tab title", () => {
  it("is just Monkeybench, on every page", () => {
    expect(siteMetadata({}).title).toBe("Monkeybench");
    const appDir = new URL("../src/app", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
    const titled = pages(appDir).filter((p) =>
      /metadata\s*=\s*\{[^}]*title/s.test(readFileSync(p, "utf8")),
    );
    expect(titled).toEqual([]);
  });
});
