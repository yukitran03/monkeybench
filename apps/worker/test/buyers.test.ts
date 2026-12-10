import { entryCommitment } from "@monkeybench/chain";
import { createRepo, type Repo } from "@monkeybench/db";
import { createTestDb } from "@monkeybench/db/migrate";
import { address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import type { PayFn } from "../src/ctx";
import { buyArenaCalls } from "../src/steps/buyers";
import { toTeamWallet } from "../src/x402";
import { fakeAddress, fakeSolana, testCtx } from "./helpers";

const T = 1796673600;
const PERIOD = { configHash: "ef".repeat(32), startT: T - 7200 };
const SALT = "ab".repeat(32);
const entrant = (team: string) => fakeAddress(`entrant-${team}`);
const commitment = (team: string, ps: number[]) =>
  entryCommitment({ t: T, entrant: address(entrant(team)), ps, saltHex: SALT });

/** Two worker teams for hour T: flow+mem sealed, safety-mem sealed unless told otherwise. */
async function setup(opts: { safetySealed?: boolean } = {}): Promise<Repo> {
  const repo = createRepo(await createTestDb());
  for (const [team, ps] of [
    ["flow+mem", [6200, 1500]],
    ["safety-mem", [3000, 4000]],
  ] as const) {
    await repo.insertArenaEntry({
      t: T,
      team,
      authority: fakeAddress(`wallet-${team}`),
      ps: [...ps],
      saltHex: SALT,
      commitment: commitment(team, [...ps]),
      periodConfigHash: PERIOD.configHash,
      periodStartT: PERIOD.startT,
      status: "pending",
    });
    if (team === "flow+mem" || opts.safetySealed !== false)
      await repo.updateArenaEntry(T, team, { status: "sealed", sealSig: `seal-${team}` });
  }
  return repo;
}

const chainSeals = {
  [`flow+mem:${T}`]: {
    commitmentHex: commitment("flow+mem", [6200, 1500]),
    entrant: entrant("flow+mem"),
    period: "P",
  },
  [`safety-mem:${T}`]: {
    commitmentHex: commitment("safety-mem", [3000, 4000]),
    entrant: entrant("safety-mem"),
    period: "P",
  },
};

/** Sells what the seller route would: the team's stored calls. Records every purchase. */
function seller(repo: Repo, tamper = false) {
  const bought: { buyer: string; url: string; payTo: string }[] = [];
  const pay: PayFn = async (buyer, url, payTo) => {
    bought.push({ buyer, url, payTo });
    const team = decodeURIComponent(url.split("/").at(-2)!).replace(/^mb-/, "");
    const e = (await repo.arenaEntriesFor(T)).find((x) => x.team === team)!;
    const ps = tamper ? [9900, 100] : (e.ps as number[]);
    return {
      body: { t: T, entrant: entrant(team), ps, saltHex: SALT },
      txSig: `tx-${buyer}-${team}`,
    };
  };
  return { pay, bought };
}

const skilled = { hours: 30, missedHours: 0, percentile: 0.995 };
const early = { hours: 3, missedHours: 0, percentile: 0.7 };
const at = (min: number) => T + min * 60;

describe("buyArenaCalls", () => {
  it("naive buys every sealed team and records the signature", async () => {
    const repo = await setup();
    const { pay, bought } = seller(repo);
    const solana = fakeSolana({ chainSeals, cards: { "flow+mem": early, "safety-mem": early } });
    await buyArenaCalls(testCtx({ repo, solana, nowSec: at(5), pay }), T);
    expect(bought.filter((b) => b.buyer === "naive").map((b) => b.url)).toEqual([
      `https://seller.test/api/x402/calls/mb-flow%2Bmem/${T}`,
      `https://seller.test/api/x402/calls/mb-safety-mem/${T}`,
    ]);
    const naive = (await repo.buyerDecisionsFor(T)).filter((d) => d.buyer === "naive");
    expect(
      naive.map((d) => [d.team, d.wallet, d.decision, d.txSig, d.amountUsdc, d.verified]),
    ).toEqual([
      ["mb-flow+mem", fakeAddress("wallet-flow+mem"), "paid", "tx-naive-flow+mem", "0.01", true],
      [
        "mb-safety-mem",
        fakeAddress("wallet-safety-mem"),
        "paid",
        "tx-naive-safety-mem",
        "0.01",
        true,
      ],
    ]);
  });

  it("skeptic refuses a team whose scorecard is not Skilled, with the verdict as the reason", async () => {
    const repo = await setup();
    const { pay, bought } = seller(repo);
    const solana = fakeSolana({ chainSeals, cards: { "flow+mem": early } });
    await buyArenaCalls(testCtx({ repo, solana, nowSec: at(5), pay }), T);
    expect(bought.some((b) => b.buyer === "skeptic")).toBe(false);
    const skeptic = (await repo.buyerDecisionsFor(T)).filter((d) => d.buyer === "skeptic");
    expect(skeptic.map((d) => [d.team, d.decision, d.reason])).toEqual([
      ["mb-flow+mem", "refused", "Too early: 3 of 24 hours"],
      ["mb-safety-mem", "refused", "Too early: 0 of 24 hours"],
    ]);
  });

  it("skeptic buys a Skilled team", async () => {
    const repo = await setup();
    const { pay } = seller(repo);
    const solana = fakeSolana({ chainSeals, cards: { "flow+mem": skilled, "safety-mem": early } });
    await buyArenaCalls(testCtx({ repo, solana, nowSec: at(5), pay }), T);
    const skeptic = (await repo.buyerDecisionsFor(T)).filter((d) => d.buyer === "skeptic");
    expect(skeptic.map((d) => [d.team, d.decision])).toEqual([
      ["mb-flow+mem", "paid"],
      ["mb-safety-mem", "refused"],
    ]);
  });

  it("marks a purchase whose calls do not hash to the seal as unverified", async () => {
    const repo = await setup();
    const { pay } = seller(repo, true);
    await buyArenaCalls(
      testCtx({ repo, solana: fakeSolana({ chainSeals }), nowSec: at(5), pay }),
      T,
    );
    const naive = (await repo.buyerDecisionsFor(T)).filter((d) => d.buyer === "naive");
    expect(naive.map((d) => [d.decision, d.verified])).toEqual([
      ["paid", false],
      ["paid", false],
    ]);
  });

  it("keeps a settled payment as paid with its signature when the seal cannot be read", async () => {
    const repo = await setup();
    const { pay } = seller(repo);
    const solana = fakeSolana({ chainSeals });
    solana.sealOf = async () => {
      throw new Error("rpc 503");
    };
    await buyArenaCalls(testCtx({ repo, solana, nowSec: at(5), pay }), T);
    const naive = (await repo.buyerDecisionsFor(T)).filter((d) => d.buyer === "naive");
    expect(naive.map((d) => [d.decision, d.txSig, d.verified])).toEqual([
      ["paid", "tx-naive-flow+mem", null],
      ["paid", "tx-naive-safety-mem", null],
    ]);
  });

  it("does not call a purchase a mismatch when the seal is not readable yet", async () => {
    const repo = await setup();
    const { pay } = seller(repo);
    await buyArenaCalls(testCtx({ repo, solana: fakeSolana({}), nowSec: at(5), pay }), T);
    const naive = (await repo.buyerDecisionsFor(T)).filter((d) => d.buyer === "naive");
    expect(naive.map((d) => d.verified)).toEqual([null, null]);
  });

  it("stops buying when the window closes during the round of purchases", async () => {
    const repo = await setup();
    let now = at(8.9);
    const good = seller(repo).pay;
    const pay: PayFn = async (buyer, url, payTo) => {
      now = at(9.5); // the first purchase took long
      return good(buyer, url, payTo);
    };
    await buyArenaCalls(
      testCtx({ repo, solana: fakeSolana({ chainSeals }), nowSec: () => now, pay }),
      T,
    );
    expect((await repo.buyerDecisionsFor(T)).filter((d) => d.decision === "paid")).toHaveLength(1);
  });

  it("records a failed payment and goes on to the next team", async () => {
    const repo = await setup();
    const good = seller(repo).pay;
    const pay: PayFn = async (buyer, url, payTo) => {
      if (url.includes("flow")) throw new Error("facilitator down");
      return good(buyer, url, payTo);
    };
    await buyArenaCalls(
      testCtx({ repo, solana: fakeSolana({ chainSeals }), nowSec: at(5), pay }),
      T,
    );
    const naive = (await repo.buyerDecisionsFor(T)).filter((d) => d.buyer === "naive");
    expect(naive.map((d) => [d.team, d.decision, d.reason])).toEqual([
      ["mb-flow+mem", "failed", "facilitator down"],
      ["mb-safety-mem", "paid", null],
    ]);
  });

  it("skips a team whose seal has not landed, so a later tick can buy it", async () => {
    const repo = await setup({ safetySealed: false });
    const { pay } = seller(repo);
    await buyArenaCalls(
      testCtx({ repo, solana: fakeSolana({ chainSeals }), nowSec: at(5), pay }),
      T,
    );
    expect((await repo.buyerDecisionsFor(T)).some((d) => d.team === "mb-safety-mem")).toBe(false);
    await repo.updateArenaEntry(T, "safety-mem", { status: "sealed", sealSig: "late" });
    await buyArenaCalls(
      testCtx({ repo, solana: fakeSolana({ chainSeals }), nowSec: at(3), pay }),
      T,
    );
    expect(
      (await repo.buyerDecisionsFor(T)).filter(
        (d) => d.team === "mb-safety-mem" && d.buyer === "naive",
      ),
    ).toHaveLength(1);
  });

  it("does nothing outside T+1.5′..T+9′", async () => {
    const repo = await setup();
    const { pay, bought } = seller(repo);
    for (const min of [-5, 0, 1, 9, 10])
      await buyArenaCalls(
        testCtx({ repo, solana: fakeSolana({ chainSeals }), nowSec: at(min), pay }),
        T,
      );
    expect(bought).toEqual([]);
    expect(await repo.buyerDecisionsFor(T)).toEqual([]);
  });
});

describe("toTeamWallet", () => {
  const offer = (payTo: string) => ({ scheme: "exact", payTo, amount: "10000" });

  it("keeps only the offers that pay the team's own wallet", () => {
    const required = { x402Version: 2, accepts: [offer("Other"), offer("Team")] };
    expect(toTeamWallet(required, "Team").accepts).toEqual([offer("Team")]);
  });

  it("refuses a sale that would pay anyone but the team", () => {
    expect(() => toTeamWallet({ accepts: [offer("Other")] }, "Team")).toThrow(
      "the sale asks to be paid to Other, not the team's wallet Team",
    );
  });
});

describe("buyArenaCalls pays the team's wallet", () => {
  it("tells the payment which wallet must receive it: the team's, from its seal record", async () => {
    const repo = await setup();
    const { pay, bought } = seller(repo);
    const solana = fakeSolana({ chainSeals, cards: { "flow+mem": early, "safety-mem": early } });
    await buyArenaCalls(testCtx({ repo, solana, nowSec: at(5), pay }), T);
    expect(bought.filter((b) => b.buyer === "naive").map((b) => b.payTo)).toEqual([
      fakeAddress("wallet-flow+mem"),
      fakeAddress("wallet-safety-mem"),
    ]);
  });
});
