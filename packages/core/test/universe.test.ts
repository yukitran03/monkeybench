import { describe, expect, it } from "vitest";
import { costThreshold, selectUniverse } from "../src/index";
import { info, NOW, pool } from "./fixtures/universe";

function tokens(trending: unknown, infos: Record<string, unknown>): string[] {
  return selectUniverse(trending, infos, NOW).map((entry) => entry.token);
}

describe("selectUniverse", () => {
  it("keeps a pool that passes every rule, with its cost threshold", () => {
    const [entry] = selectUniverse({ data: [pool("aaa", {})] }, { aaa: info("aaa") }, NOW);
    expect(entry).toMatchObject({ token: "aaa", pool: "pool-aaa", reserveUsd: 120000.5, rank: 1 });
    expect(entry?.c).toBe(costThreshold(120000.5));
  });

  it("excludes thin pools, low volume and pools younger than 2 hours", () => {
    const trending = {
      data: [
        pool("thin", { reserve: "42473.27" }),
        pool("quiet", { volH1: "9999" }),
        pool("young", { createdHoursAgo: 1 }),
      ],
    };
    expect(
      tokens(trending, { thin: info("thin"), quiet: info("quiet"), young: info("young") }),
    ).toEqual([]);
  });

  it("excludes tokens with a mint or freeze authority, honeypots and unfinished launches", () => {
    const trending = { data: ["mint", "frz", "honey", "launch", "ok"].map((t) => pool(t, {})) };
    const infos = {
      mint: info("mint", { mint: "Auth111" }),
      frz: info("frz", { freeze: "Auth222" }),
      honey: info("honey", { honeypot: "yes" }),
      launch: info("launch", { completed: false }),
      ok: info("ok", { completed: true }),
    };
    expect(tokens(trending, infos)).toEqual(["ok"]);
  });

  it('reads CoinGecko authority flags: "no" and unknown pass, "yes" fails', () => {
    const trending = { data: ["revoked", "unknown", "minty", "frozen"].map((t) => pool(t, {})) };
    const infos = {
      revoked: info("revoked", { mint: "no", freeze: "no" }),
      unknown: info("unknown", { mint: null, freeze: null }),
      minty: info("minty", { mint: "yes", freeze: "no" }),
      frozen: info("frozen", { mint: "no", freeze: "yes" }),
    };
    expect(tokens(trending, infos)).toEqual(["revoked", "unknown"]);
  });

  it("excludes a token whose info is missing", () => {
    expect(tokens({ data: [pool("noinfo", {})] }, {})).toEqual([]);
  });

  it("keeps the higher-ranked pool when a token trends twice", () => {
    const trending = {
      data: [pool("dup", { address: "first" }), pool("dup", { address: "second" })],
    };
    const [entry] = selectUniverse(trending, { dup: info("dup") }, NOW);
    expect(entry?.pool).toBe("first");
  });

  it("returns at most 10 tokens in trending order", () => {
    const names = Array.from({ length: 14 }, (_, i) => `t${i}`);
    const trending = { data: names.map((t) => pool(t, {})) };
    const infos = Object.fromEntries(names.map((t) => [t, info(t)]));
    expect(tokens(trending, infos)).toEqual(names.slice(0, 10));
  });

  it("returns nothing for a malformed trending response", () => {
    expect(tokens({ status: { error_code: 429 } }, {})).toEqual([]);
  });
});
