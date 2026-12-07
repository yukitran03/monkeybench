import { describe, expect, it } from "vitest";
import { siteUrl } from "../src/lib/site";

describe("siteUrl", () => {
  it("prefers SITE_URL, then Railway's public domain, then localhost", () => {
    expect(
      siteUrl({ SITE_URL: "https://monkeybench.xyz/", RAILWAY_PUBLIC_DOMAIN: "x.up.railway.app" }),
    ).toBe("https://monkeybench.xyz");
    expect(siteUrl({ SITE_URL: "", RAILWAY_PUBLIC_DOMAIN: "web-production.up.railway.app" })).toBe(
      "https://web-production.up.railway.app",
    );
    expect(siteUrl({})).toBe("http://localhost:3100");
  });
});
