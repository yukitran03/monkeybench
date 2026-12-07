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
});
