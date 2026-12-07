import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config";

describe("loadConfig", () => {
  it("applies defaults", () => {
    const cfg = loadConfig({ COINGECKO_API_KEY: "k", DATABASE_URL: "postgres://x" });
    expect(cfg.SOLANA_RPC_URL).toBe("https://api.devnet.solana.com");
    expect(cfg.PORT).toBe(8080);
  });

  it("names missing variables without echoing values", () => {
    expect(() => loadConfig({ DATABASE_URL: "postgres://secret-host" })).toThrow(
      /COINGECKO_API_KEY/,
    );
    expect(() => loadConfig({ DATABASE_URL: "postgres://secret-host" })).not.toThrow(/secret-host/);
  });

  it("treats empty optional values as unset, as an .env file with blank lines gives them", () => {
    const cfg = loadConfig({
      COINGECKO_API_KEY: "k",
      DATABASE_URL: "postgres://x",
      ANTHROPIC_API_KEY: "",
      COMMITTER_SECRET: "",
    });
    expect(cfg.ANTHROPIC_API_KEY).toBeUndefined();
    expect(cfg.COMMITTER_SECRET).toBeUndefined();
  });
});
