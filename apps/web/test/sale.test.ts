import { entrantPda } from "@monkeybench/chain";
import { createRepo, type Repo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { address } from "@solana/kit";
import { beforeEach, describe, expect, it } from "vitest";
import { saleFor, saleFromPath } from "../src/lib/sale";

const T = 1796673600;
// Made-up but valid base58 addresses: the system program and the memo program.
const WALLET = "11111111111111111111111111111111";

let repo: Repo;

beforeEach(async () => {
  repo = createRepo(await createTestDb());
  await repo.upsertArenaRound(T, {
    tokens: [
      { token: "tokA", pool: "poolA", c: 0.01 },
      { token: "tokB", pool: "poolB", c: 0.01 },
    ],
    universeHash: "u",
    status: "opened",
    roundSig: "r",
  });
  await repo.insertArenaEntry({
    t: T,
    team: "flow+mem",
    authority: WALLET,
    ps: [6200, 1500],
    saltHex: "ab".repeat(32),
    commitment: "cd".repeat(32),
    periodConfigHash: "ef".repeat(32),
    periodStartT: T - 7200,
    status: "pending",
  });
});

const sealed = () => repo.updateArenaEntry(T, "flow+mem", { status: "sealed", sealSig: "s" });

describe("saleFor", () => {
  it("sells a sealed team's calls from T+1′, once no seal can join the hour, to its own wallet", async () => {
    await sealed();
    const sale = await saleFor(repo, "mb-flow+mem", T, T + 60);
    expect(sale).toEqual({
      status: 200,
      payTo: WALLET,
      body: {
        team: "mb-flow+mem",
        t: T,
        wallet: WALLET,
        entrant: await entrantPda(address(WALLET)),
        tokens: ["tokA", "tokB"],
        ps: [6200, 1500],
        saltHex: "ab".repeat(32),
        commitment: "cd".repeat(32),
      },
    });
  });

  it("is not open before T+1′, so nobody can copy the calls into a seal of their own", async () => {
    await sealed();
    expect((await saleFor(repo, "mb-flow+mem", T, T - 300)).status).toBe(425);
    expect((await saleFor(repo, "mb-flow+mem", T, T + 59)).status).toBe(425);
  });

  it("closes the sale at T+10′", async () => {
    await sealed();
    expect((await saleFor(repo, "mb-flow+mem", T, T + 599)).status).toBe(200);
    expect((await saleFor(repo, "mb-flow+mem", T, T + 600)).status).toBe(410);
  });

  it("has nothing to sell for an unknown team or a seal that has not landed", async () => {
    expect((await saleFor(repo, "mb-flow+mem", T, T + 60)).status).toBe(404);
    await sealed();
    expect((await saleFor(repo, "mb-nobody", T, T + 60)).status).toBe(404);
    expect((await saleFor(repo, "mb-flow+mem", T + 3600, T + 60)).status).toBe(404);
  });
});

describe("saleFromPath", () => {
  it("reads the team and hour from the request path", () => {
    expect(saleFromPath(`/api/x402/calls/mb-flow%2Bmem/${T}`)).toEqual({
      team: "mb-flow+mem",
      t: T,
    });
    expect(saleFromPath(`/api/x402/calls/example-momentum/${T}`)).toEqual({
      team: "example-momentum",
      t: T,
    });
    expect(saleFromPath("/api/x402/calls/x/notanumber")).toBeNull();
  });
});

describe("publicUrl", () => {
  it("names the sale by the address buyers use, not the container's", async () => {
    const { publicUrl } = await import("../src/lib/sale");
    const headers = new Headers({
      "x-forwarded-host": "monkeybench.example",
      "x-forwarded-proto": "https",
    });
    expect(publicUrl("http://localhost:8080/api/x402/calls/mb-a/7200", headers)).toBe(
      "https://monkeybench.example/api/x402/calls/mb-a/7200",
    );
    expect(publicUrl("http://localhost:8080/x?y=1", new Headers())).toBe(
      "http://localhost:8080/x?y=1",
    );
  });
});
