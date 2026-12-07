// Fills a LOCAL database with labelled sample data so the website can be previewed before the
// benchmark has run. Refuses any non-local DATABASE_URL. Token names and logos are real CoinGecko
// metadata; every score, call and memo here is made up and the period is marked as a shakedown.
import { costThreshold, seededRandom, sha256Hex, VARIANTS, parseVariant } from "@monkeybench/core";
import { createRepo } from "@monkeybench/db";
import { createDb } from "@monkeybench/db/migrate";
import { assertLocalDatabase } from "../src/lib/local-only";

const TOKENS = [
  {
    token: "2V1VcRwbu9qpdfApnZ8iMwX8dTjZJK8eRy55jR5Upump",
    symbol: "Blip",
    name: "Blip",
    image: "https://assets.geckoterminal.com/2ox7g52zxakanzhqwxv2etdye78b",
    pool: "2SsqUyn6b56CVFYPuntD7Yjz9XMZVVjEq6CFySjof46c",
    reserve: 50862,
    price: 0.000308,
  },
  {
    token: "AUuCEHQ7sm2i5GmaHrpE961voWcTY8U6mgrkhcV7pump",
    symbol: "QST",
    name: "QuStream",
    image: "https://coin-images.coingecko.com/coins/images/54695/small/qstlogocoin.png?1741096558",
    pool: "CN5L4sc6NJEHYGcLX2Rdz9qk4FgTdphJVLWgjNGGovYQ",
    reserve: 161213,
    price: 0.00251,
  },
  {
    token: "DKu9kykSfbN5LBfFXtNNDPaX35o4Fv6vJ9FKk7pZpump",
    symbol: "AVA",
    name: "Ava AI",
    image:
      "https://coin-images.coingecko.com/coins/images/51935/small/7VZQ0qhB_400x400_%282%29.jpg?1732206907",
    pool: "GjvW8JQSpKG5ogjyD3zozfaeJSShTajS5ZFrexT8L12k",
    reserve: 1026279,
    price: 0.00883,
  },
  {
    token: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN",
    symbol: "TRUMP",
    name: "OFFICIAL TRUMP",
    image: "https://coin-images.coingecko.com/coins/images/53746/small/trump.png?1737171561",
    pool: "3C5YE97HADPDxZehYq9Cis8AXr9aNyrUsczKzE1nDbW9",
    reserve: 3161232,
    price: 0.747,
  },
  {
    token: "2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM",
    symbol: "CLAUDIA",
    name: "Claudia",
    image: "https://coin-images.coingecko.com/coins/images/102179377/small/claudia.png?1795766808",
    pool: "Fe7bpDYCs74GqiCUF14HwgUMToPKV1d9mDYVX5BTohFr",
    reserve: 492578,
    price: 0.0112,
  },
  {
    token: "HsRpHQn6VbyMs5b5j5SV6xQ2VvpvvCCzu19GjytVSCoz",
    symbol: "STRK",
    name: "STRK",
    image: "https://coin-images.coingecko.com/coins/images/26433/small/starknet.png?1696525507",
    pool: "Eq9tFRMHQ2y7pu9Cp1J8WfQMtQWxCm6KqG3E8XqHAxUg",
    reserve: 238945,
    price: 0.0602,
  },
  {
    token: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump",
    symbol: "Fartcoin",
    name: "Fartcoin",
    image: "https://coin-images.coingecko.com/coins/images/50891/small/fart.jpg?1729503972",
    pool: "Bzc9NZfMqkXR6fz1DBph7BDf9BroyEf6pnzESP7v5iiw",
    reserve: 3799379,
    price: 0.0612,
  },
  {
    token: "HLXa8TgMpY2Q3FCHDRHuYteAgF12H2aeSeweSr72pump",
    symbol: "Suzy",
    name: "Suzy",
    image: "https://assets.geckoterminal.com/tpjvke170zxvvizdhrwaibrv3kvp",
    pool: "8J8PNi7n269rFdxzyWzKDqgdT24tfrz38LBU38okTwWQ",
    reserve: 56340,
    price: 0.000561,
  },
];

const LESSONS = {
  flow: [
    "Net buying in the last trades without new buyers rarely lasts the hour.",
    "When sellers outnumber buyers in the last 5 minutes, keep p under 0.2.",
  ],
  safety: [
    "High top-10 concentration with a falling price: lower p, the exits are crowded.",
    "A low GT score alone says little about the next hour.",
  ],
  momentum: [
    "A spike of more than 15% in 5 minutes usually gives back half within the hour.",
    "Rising volume trend with flat price is not a signal by itself.",
  ],
} as const;

assertLocalDatabase(process.env.DATABASE_URL);
const { db, close } = await createDb(process.env.DATABASE_URL!);
const repo = createRepo(db);
const random = seededRandom(sha256Hex("monkeybench-sample"));
const clamp = (p: number) => Math.min(0.95, Math.max(0.03, p));

const now = Math.floor(Date.now() / 1000);
const lastSettled = Math.floor(now / 3600) * 3600 - 7200;
const period = await repo.createPeriod({
  configHash: "sample-data",
  official: false,
  startT: lastSettled - 35 * 3600,
});

async function walk(t: number, to: "committed" | "missed") {
  for (const s of ["pending", "universe", "snapshot", "analyzed"] as const)
    await repo.upsertBatch(t, { status: s });
  if (to === "missed")
    return repo.upsertBatch(t, { status: "missed", error: "commit: sample missed hour" });
  return repo.upsertBatch(t, { status: "committed" });
}

for (let h = 0; h <= 36; h++) {
  const t = lastSettled - 35 * 3600 + h * 3600;
  const sealedOnly = h === 36;
  const picked = TOKENS.filter((_, i) => (i + h) % 4 !== 0).slice(0, 6);
  const universe = picked.map((x, i) => ({
    token: x.token,
    symbol: x.symbol,
    pool: x.pool,
    reserveUsd: x.reserve,
    c: costThreshold(x.reserve),
    rank: i + 1,
  }));
  if (h === 20) {
    await walk(t, "missed");
    continue;
  }
  await walk(t, "committed");
  await repo.upsertBatch(t, {
    periodId: period.id,
    configHash: "sample-data",
    universe,
    memoSig: `SAMPLE${sha256Hex(`memo${t}`).slice(0, 40)}`,
    batchHash: sha256Hex(`batch${t}`),
    callsRoot: sha256Hex(`calls${t}`),
    snapshotRoot: sha256Hex(`snap${t}`),
    batchJson: JSON.stringify({ sample: true, callCount: VARIANTS.length * universe.length }),
    committedAt: new Date((t - 660) * 1000),
  });
  await repo.insertSnapshots(
    picked.flatMap((x) => [
      {
        t,
        token: x.token,
        kind: "safety",
        path: `/onchain/networks/solana/tokens/${x.token}/info`,
        fetchedAt: t - 840,
        status: 200,
        bodySha256: "sample",
        body: JSON.stringify({
          data: { attributes: { name: x.name, symbol: x.symbol, image: { small: x.image } } },
        }),
      },
      {
        t,
        token: x.token,
        kind: "flow",
        path: `/onchain/networks/solana/pools/${x.pool}`,
        fetchedAt: t - 840,
        status: 200,
        bodySha256: "sample",
        body: JSON.stringify({
          data: {
            attributes: {
              base_token_price_usd: String(x.price * (0.9 + random() * 0.2)),
              price_change_percentage: {
                h1: String((random() - 0.45) * 12),
                h24: String((random() - 0.4) * 60),
              },
              volume_usd: { h1: String(10_000 + random() * 150_000) },
            },
          },
        }),
      },
    ]),
  );
  const ys = picked.map(() => (random() < 0.24 ? 1 : 0) as 0 | 1);
  await repo.insertCalls(
    VARIANTS.flatMap((variant) => {
      const { analyst, memory } = parseVariant(variant);
      return picked.map((x, i) => {
        const y = ys[i]!;
        const signal = memory ? (y ? 0.3 : -0.08) * Math.min(1, 0.4 + h / 40) : y ? 0.1 : -0.03;
        return {
          t,
          variant,
          analyst,
          memory,
          token: x.token,
          p: Number(clamp(0.24 + signal + (random() - 0.5) * 0.22).toFixed(3)),
          reason: `Sample call by ${analyst}${memory ? " with memory" : ""}.`,
        };
      });
    }),
  );
  if (sealedOnly) continue;
  await repo.insertOutcomes(
    picked.map((x, i) => ({
      t,
      token: x.token,
      pool: x.pool,
      entry: 1,
      exit: 1 + (ys[i] ? 0.03 : -0.01),
      ret: ys[i] ? 0.03 : -0.01,
      c: costThreshold(x.reserve),
      y: ys[i]!,
      void: false,
      missingMinutes: 0,
      reason: null,
    })),
  );
  await repo.upsertBatch(t, {
    status: "settled",
    settleSig: `SAMPLE${sha256Hex(`settle${t}`).slice(0, 40)}`,
    settleHash: sha256Hex(`settled${t}`),
    settledAt: new Date((t + 3900) * 1000),
  });
  if (h % 9 === 4) {
    for (const analyst of ["flow", "safety", "momentum"] as const) {
      const text = LESSONS[analyst][Math.floor(h / 9) % 2]!;
      await repo.insertLesson({
        analyst,
        createdAt: new Date((t + 3960) * 1000),
        text,
        hash: sha256Hex(text),
        sourceT: t,
      });
    }
  }
}

await close();
console.log(`Sample data written: 36 hours (1 missed, 1 sealed) in shakedown period ${period.id}.`);
