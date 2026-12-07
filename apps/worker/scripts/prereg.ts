import { readFileSync } from "node:fs";
import { configHash } from "@monkeybench/core";
import { createRepo } from "@monkeybench/db";
import { createDb } from "@monkeybench/db/migrate";
import { frozenConfig } from "../src/frozen-config";
import { firstOfficialT, preregHash } from "../src/prereg";
import { createSolana } from "../src/solana";

// Anchors PREREGISTRATION.md on Solana and opens the official period at the next unstarted hour.
const { DATABASE_URL, COMMITTER_SECRET, ANTHROPIC_API_KEY } = process.env;
const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
if (!DATABASE_URL || !COMMITTER_SECRET || !ANTHROPIC_API_KEY) {
  console.error("DATABASE_URL, COMMITTER_SECRET and ANTHROPIC_API_KEY must all be set.");
  process.exit(1);
}

const sha = preregHash(readFileSync(process.argv[2] ?? "../../PREREGISTRATION.md", "utf8"));
const solana = await createSolana({ rpcUrl, secret: COMMITTER_SECRET });
const preregSig = await solana.memo(`mb1:prereg:${sha}`);

const { db, close } = await createDb(DATABASE_URL);
const startT = firstOfficialT(Math.floor(Date.now() / 1000));
const period = await createRepo(db).createPeriod({
  configHash: configHash(frozenConfig()),
  official: true,
  preregSha: sha,
  preregSig,
  startT,
});
await close();

console.log("Paste under 'Anchored at' in PREREGISTRATION.md:");
console.log(`- Pre-registration SHA-256: \`${sha}\``);
console.log(`- Memo: https://explorer.solana.com/tx/${preregSig}?cluster=devnet`);
console.log(`- Config hash: \`${period.configHash}\``);
console.log(
  `- Official period ${period.id} starts with the hour ${new Date(startT * 1000).toISOString()}`,
);
