#!/usr/bin/env node
// Check Monkeybench's claims yourself: reads public devnet state and the live site, and re-scores
// the latest settled hour with code written apart from the program. Node 22+, no install, no
// keys. With COINGECKO_API_KEY set it also checks the posted prices against CoinGecko.
//
//   node scripts/verify.mjs [--site https://…] [--rpc https://…]

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const SITE = arg("--site", "https://monkeybenchweb-production.up.railway.app");
const RPC = arg("--rpc", process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com");
const PROGRAM = "3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La";
const USDC = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const DISC = {
  period: [238, 24, 19, 43, 114, 210, 252, 212],
  round: [87, 127, 165, 51, 73, 78, 116, 174],
  outcomes: [121, 149, 210, 40, 236, 181, 183, 46],
  entry: [63, 18, 152, 113, 215, 246, 221, 250],
  scorecard: [168, 205, 6, 163, 21, 37, 32, 233],
};

let passed = 0;
let failed = 0;
const short = (s) => `${s.slice(0, 4)}…${s.slice(-4)}`;
const pass = (m) => (passed++, console.log(`PASS  ${m}`));
const fail = (m) => (failed++, console.log(`FAIL  ${m}`));
const info = (m) => console.log(`INFO  ${m}`);
const check = (ok, m, why = "") => (ok ? pass(m) : fail(why ? `${m}: ${why}` : m));

async function rpc(method, params) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      continue;
    }
    const body = await res.json();
    if (body.error) throw new Error(`${method}: ${body.error.message}`);
    return body.result;
  }
  throw new Error(`${method}: rate limited`);
}

const b64 = (bytes) => Buffer.from(bytes).toString("base64");
const i64 = (t) => {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(BigInt(t));
  return b;
};

/** Program accounts of one type (by size and discriminator), optionally with t at an offset. */
async function accounts(size, disc, tAt) {
  const filters = [
    { dataSize: size },
    { memcmp: { offset: 0, bytes: b64(disc), encoding: "base64" } },
  ];
  if (tAt)
    filters.push({ memcmp: { offset: tAt.offset, bytes: b64(i64(tAt.t)), encoding: "base64" } });
  const found = await rpc("getProgramAccounts", [PROGRAM, { encoding: "base64", filters }]);
  return found.map((a) => ({ pubkey: a.pubkey, data: Buffer.from(a.account.data[0], "base64") }));
}

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(buf) {
  let n = BigInt(`0x${Buffer.from(buf).toString("hex") || "0"}`);
  let out = "";
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const byte of buf) {
    if (byte !== 0) break;
    out = `1${out}`;
  }
  return out;
}

// Account layouts (with the 8-byte discriminator), as in programs/monkeybench/src/state.rs.
function readPeriod(d) {
  return {
    startT: Number(d.readBigInt64LE(72)),
    official: d[80] === 1,
    openedSlot: d.readBigUInt64LE(89),
  };
}

function readRound(d) {
  const n = d[16];
  return {
    t: Number(d.readBigInt64LE(8)),
    n,
    pools: Array.from({ length: n }, (_, i) => base58(d.subarray(337 + 32 * i, 369 + 32 * i))),
    cost: Array.from({ length: n }, (_, i) => d.readDoubleLE(657 + 8 * i)),
  };
}
function readOutcomes(d) {
  const n = d[16];
  return {
    t: Number(d.readBigInt64LE(8)),
    n,
    entry: Array.from({ length: n }, (_, i) => d.readDoubleLE(17 + 8 * i)),
    exit: Array.from({ length: n }, (_, i) => d.readDoubleLE(97 + 8 * i)),
    voidMask: d.readUInt16LE(177),
    upMask: d.readUInt16LE(179),
  };
}
function readEntry(d) {
  const n = d[112];
  return {
    entrant: base58(d.subarray(40, 72)),
    t: Number(d.readBigInt64LE(104)),
    n,
    ps: Array.from({ length: n }, (_, i) => d.readUInt16LE(113 + 2 * i)),
    forfeited: d[133] === 1,
    scored: d[134],
    brier: d.readUInt32LE(135),
    worse: d.readUInt16LE(139),
    tied: d.readUInt16LE(141),
  };
}

// The arena's scoring, re-implemented here from PREREGISTRATION.md ("Arena"), not imported.
function upMask(o, cost) {
  let mask = 0;
  for (let i = 0; i < o.n; i++)
    if (((o.voidMask >> i) & 1) === 0 && o.exit[i] / o.entry[i] - 1 > cost[i]) mask |= 1 << i;
  return mask;
}
function monkeySeed(o) {
  const f64s = (xs) =>
    Buffer.concat(
      xs.map((x) => {
        const b = Buffer.alloc(8);
        b.writeDoubleLE(x);
        return b;
      }),
    );
  const v = Buffer.alloc(2);
  v.writeUInt16LE(o.voidMask);
  return createHash("sha256")
    .update(
      Buffer.concat([
        Buffer.from("mb1:monkeys:v1"),
        i64(o.t),
        Buffer.from([o.n]),
        f64s(o.entry),
        f64s(o.exit),
        v,
      ]),
    )
    .digest();
}
function sfc32(seed) {
  let [a, b, c, d] = [0, 4, 8, 12].map((k) => seed.readUInt32BE(k));
  return () => {
    const t = (((a + b) >>> 0) + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = ((c << 21) | (c >>> 11)) >>> 0;
    c = (c + t) >>> 0;
    return t;
  };
}
function scoreHour(e, o) {
  const P = [];
  const Y = [];
  e.ps.forEach((p, i) => {
    if (((o.voidMask >> i) & 1) === 1) return;
    P.push(p);
    Y.push(((o.upMask >> i) & 1) === 1 ? 10_000 : 0);
  });
  const sum = (xs) => xs.reduce((s, p, k) => s + (p - Y[k]) ** 2, 0);
  const next = sfc32(monkeySeed(o));
  const brier = sum(P);
  let worse = 0;
  let tied = 0;
  for (let m = 0; m < 1000; m++) {
    const perm = [...P];
    for (let i = perm.length - 1; i > 0; i--) {
      const j = Math.floor((next() * (i + 1)) / 2 ** 32);
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    const total = sum(perm);
    if (total > brier) worse++;
    else if (total === brier) tied++;
  }
  return { scored: P.length, brier, worse, tied };
}

async function main() {
  console.log(`Monkeybench claims, checked against ${RPC} and ${SITE}\n`);

  // 1. The program: frozen, and not redeployed since the official period opened.
  const prog = await rpc("getAccountInfo", [PROGRAM, { encoding: "base64" }]);
  check(
    prog?.value?.executable === true &&
      prog.value.owner === "BPFLoaderUpgradeab1e11111111111111111111111",
    `program ${short(PROGRAM)} is an executable program on devnet`,
  );
  // The loader's Program account holds the address of its ProgramData: `u32 2`, then the key.
  const programData = base58(Buffer.from(prog.value.data[0], "base64").subarray(4, 36));
  // ProgramData starts `u32 3`, the slot of the last deploy, then an optional upgrade authority.
  const header = await rpc("getAccountInfo", [
    programData,
    { encoding: "base64", dataSlice: { offset: 0, length: 45 } },
  ]);
  const pd = Buffer.from(header.value.data[0], "base64");
  const deploySlot = pd.readBigUInt64LE(4);
  check(
    pd[12] === 0,
    `program ${short(PROGRAM)} is frozen: it has no upgrade authority, so no one can change it`,
  );
  const [period] = (await accounts(98, DISC.period))
    .map((a) => readPeriod(a.data))
    .filter((p) => p.official)
    .sort((a, b) => b.startT - a.startT);
  check(
    period !== undefined && deploySlot < period.openedSlot,
    `its code was last deployed at slot ${deploySlot}, before the official period opened at slot ${period?.openedSlot}`,
  );

  // 2. The latest settled hour: the program's own up/down, re-derived from its posted prices.
  const outcomes = (await accounts(222, DISC.outcomes))
    .map((a) => readOutcomes(a.data))
    .sort((a, b) => b.t - a.t);
  check(outcomes.length > 0, `${outcomes.length} hours have CoinGecko outcomes on chain`);
  const o = outcomes[0];
  const [roundAcc] = await accounts(778, DISC.round, { offset: 8, t: o.t });
  const round = readRound(roundAcc.data);
  const hour = new Date(o.t * 1000).toISOString().slice(0, 16).replace("T", " ");
  check(
    upMask(o, round.cost) === o.upMask,
    `hour ${hour} UTC: the program's "went up" for ${o.n} tokens matches exit/entry − 1 > cost from its own prices`,
  );

  // 3. Every reveal of that hour, re-scored here: Brier and 1,000 monkeys.
  const entries = (await accounts(152, DISC.entry, { offset: 104, t: o.t })).map((a) =>
    readEntry(a.data),
  );
  const revealed = entries.filter((e) => !e.forfeited);
  let same = 0;
  for (const e of revealed) {
    const s = scoreHour(e, o);
    if (s.scored === e.scored && s.brier === e.brier && s.worse === e.worse && s.tied === e.tied)
      same++;
    else
      fail(
        `entry of ${short(e.entrant)}: program says ${e.brier}/${e.worse}/${e.tied}, re-scored ${s.brier}/${s.worse}/${s.tied}`,
      );
  }
  check(
    revealed.length > 0 && same === revealed.length,
    `hour ${hour} UTC: ${same} of ${revealed.length} reveals re-scored here give the program's Brier and monkeys exactly`,
  );

  // 4. Scorecards exist as program accounts, and the site shows what the chain holds.
  const cards = await accounts(8120, DISC.scorecard);
  check(cards.length > 0, `${cards.length} scorecards are program accounts on chain`);
  const board = await (await fetch(`${SITE}/api/agents`)).json();
  check(
    Array.isArray(board.rows) && board.rows.length > 0 && board.rows.every((r) => r.verdict?.label),
    `the site's leaderboard lists ${board.rows?.length ?? 0} teams, each with a verdict`,
  );

  // 5. x402: a team's calls are sold to the team's own wallet, only in the sale window.
  const now = Math.floor(Date.now() / 1000);
  const T = Math.floor(now / 3600) * 3600;
  // The site sells the calls of the teams our worker seals. A team that enters through the
  // public script, as an outside team would, keeps its calls itself: the sale has none (404).
  const open = now - T >= 60 && now - T < 600;
  let house = null;
  let res = null;
  for (const row of open ? board.rows.filter((r) => r.house) : []) {
    const r = await fetch(`${SITE}/api/x402/calls/${encodeURIComponent(row.name)}/${T}`);
    if (r.status === 404) continue;
    house = row;
    res = r;
    break;
  }
  if (house && res) {
    const header = res.headers.get("payment-required");
    const offer = header ? JSON.parse(Buffer.from(header, "base64").toString()) : null;
    const accept = offer?.accepts?.[0];
    check(
      res.status === 402 &&
        accept?.payTo === house.wallet &&
        accept?.asset === USDC &&
        accept?.amount === "10000",
      `${house.name}'s calls for this hour ask 0.01 devnet USDC over x402, paid to its own wallet ${short(house.wallet)}`,
    );
  } else if (open) check(false, "a house team's calls for this hour are on sale over x402");
  else
    info(
      "the x402 sale is open from T+1′ to T+10′ each hour; run again then to check the 402 itself",
    );

  // 6. A buyer's payment, read from the chain: USDC moved to the team's wallet.
  const buyers = await (await fetch(`${SITE}/api/buyers`)).json();
  const paid = buyers.decisions?.find((d) => d.decision === "paid" && d.txSig);
  if (paid) {
    const tx = await rpc("getTransaction", [
      paid.txSig,
      { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" },
    ]);
    const bal = (list) =>
      list?.find((b) => b.owner === paid.wallet && b.mint === USDC)?.uiTokenAmount.uiAmount ?? 0;
    const delta = bal(tx?.meta?.postTokenBalances) - bal(tx?.meta?.preTokenBalances);
    check(
      tx !== null && tx.meta?.err === null && Math.abs(delta - 0.01) < 1e-9,
      `the ${paid.buyer} buyer's payment ${short(paid.txSig)} moved 0.01 USDC to ${paid.team} (${short(paid.wallet)})`,
    );
  } else info("no buyer payment recorded yet");
  const skeptic = buyers.summary?.find((s) => s.buyer === "skeptic");
  if (skeptic)
    info(`the skeptic buyer has paid ${skeptic.paid} times and refused ${skeptic.refused}`);

  // 7. The rules: the hash that the official period anchors on chain.
  try {
    const text = readFileSync(new URL("../PREREGISTRATION.md", import.meta.url), "utf8");
    const above = text.slice(0, text.indexOf("## Anchored at"));
    info(
      `PREREGISTRATION.md (above "Anchored at") hashes to ${createHash("sha256").update(above).digest("hex")}`,
    );
  } catch {
    info("run from a clone of the repository to hash PREREGISTRATION.md");
  }

  // 8. Optional: the posted prices against CoinGecko.
  const key = process.env.COINGECKO_API_KEY;
  if (key) {
    const i = [...Array(o.n).keys()].find((k) => ((o.voidMask >> k) & 1) === 0);
    const base = process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3";
    const url = `${base}/onchain/networks/solana/pools/${round.pools[i]}/ohlcv/minute?aggregate=1&limit=80&before_timestamp=${o.t + 3660}`;
    const headers = base.includes("pro-api")
      ? { "x-cg-pro-api-key": key }
      : { "x-cg-demo-api-key": key };
    const list = (await (await fetch(url, { headers })).json())?.data?.attributes?.ohlcv_list ?? [];
    const at = (ts) =>
      list.filter((c) => c[0] <= ts && ts - c[0] <= 300).sort((a, b) => b[0] - a[0])[0]?.[4];
    const near = (a, b) => a !== undefined && Math.abs(a - b) / b < 1e-9;
    check(
      near(at(o.t), o.entry[i]) && near(at(o.t + 3600), o.exit[i]),
      `token ${i + 1} of hour ${hour}: the posted entry and exit are CoinGecko's 1-minute closes at T and T+60′`,
    );
  } else info("set COINGECKO_API_KEY to also check the posted prices against CoinGecko");

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exitCode = failed === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(`FAIL  ${error.message}`);
  process.exitCode = 1;
});
