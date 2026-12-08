import { createServer } from "node:http";
import { createRepo } from "@monkeybench/db";
import { createDb } from "@monkeybench/db/migrate";
import { systemClock } from "./clock";
import { createCoinGecko } from "./coingecko";
import { loadConfig } from "./config";
import type { Ctx, Solana } from "./ctx";
import { createTicker } from "./cycle";
import { healthReport } from "./health";
import { ARENA_TEAMS, deriveBuyer } from "./house-agents";
import { anthropicProvider, fakeProvider } from "./llm";
import { createSolana } from "./solana";
import { x402Pay } from "./x402";

const TICK_MS = 30_000;

const cfg = loadConfig();
const { db } = await createDb(cfg.DATABASE_URL);
const repo = createRepo(db);
const provider = cfg.ANTHROPIC_API_KEY ? anthropicProvider(cfg.ANTHROPIC_API_KEY) : fakeProvider();
const noCommitter = async (): Promise<never> => {
  throw new Error("COMMITTER_SECRET is not set");
};
const solana: Solana = cfg.COMMITTER_SECRET
  ? await createSolana({ rpcUrl: cfg.SOLANA_RPC_URL, secret: cfg.COMMITTER_SECRET })
  : {
      address: "none",
      memo: noCommitter,
      seal: noCommitter,
      settle: noCommitter,
      openPeriod: noCommitter,
      ensureHouse: noCommitter,
      openRound: noCommitter,
      roundUniverseHash: noCommitter,
      teamCard: noCommitter,
      sealOf: noCommitter,
      postOutcomes: noCommitter,
      ensureTeam: noCommitter,
      teamEntrant: noCommitter,
      sealEntry: noCommitter,
      revealEntry: noCommitter,
      unrevealedSeals: noCommitter,
      forfeit: noCommitter,
    };
if (cfg.COMMITTER_SECRET) {
  await solana.ensureHouse();
  // The arena teams are registered up front; a failure here only delays them to the next hour.
  for (const team of ARENA_TEAMS) {
    await solana.ensureTeam(team).catch((error: unknown) => {
      console.error(`team ${team}: ${error instanceof Error ? error.message : String(error)}`);
    });
  }
}

const ctx: Ctx = {
  cfg,
  cg: createCoinGecko({ apiKey: cfg.COINGECKO_API_KEY }),
  repo,
  provider,
  solana,
  clock: systemClock,
  pay: cfg.COMMITTER_SECRET
    ? x402Pay(
        {
          skeptic: await deriveBuyer(cfg.COMMITTER_SECRET, "skeptic"),
          naive: await deriveBuyer(cfg.COMMITTER_SECRET, "naive"),
        },
        cfg.SOLANA_RPC_URL,
      )
    : null,
};
const tick = createTicker(ctx);

function runTick(): void {
  tick().catch((error: unknown) => {
    console.error(`tick failed: ${error instanceof Error ? error.message : String(error)}`);
  });
}

createServer((req, res) => {
  if (req.url !== "/health") {
    res.writeHead(404).end();
    return;
  }
  repo
    .lastBeat()
    .then((beat) => {
      const report = {
        ...healthReport(beat, systemClock.nowSec()),
        provider: provider.name,
        committer: solana.address,
      };
      res
        .writeHead(report.ok ? 200 : 503, { "content-type": "application/json" })
        .end(JSON.stringify(report));
    })
    .catch(() => res.writeHead(503).end());
}).listen(cfg.PORT, () => {
  console.log(`worker up on :${cfg.PORT} (provider ${provider.name}, committer ${solana.address})`);
});

runTick();
setInterval(runTick, TICK_MS);
