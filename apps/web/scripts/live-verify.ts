import { connectDb, createRepo } from "@monkeybench/db";
import { loadHour } from "../src/lib/data";
import { assertLocalDatabase } from "../src/lib/local-only";
import { chainReader, verifyHour, type HourJson } from "../src/lib/verify";

// Runs /verify's own checks in Node for one hour of a local database against Solana devnet,
// untouched and tampered. Local databases only. Usage: tsx scripts/live-verify.ts <t>
const url = process.env.DATABASE_URL ?? "";
assertLocalDatabase(url);
const t = Number(process.argv[2]);
const { db, close } = connectDb(url, 1);
const view = await loadHour(createRepo(db), t);
await close();
if (view === null) throw new Error(`no hour ${t}`);

const hour: HourJson = {
  batchJson: view.batchJson,
  memoSig: view.batch.memoSig,
  revealed: view.revealed,
  calls: view.calls.map((c) => ({ variant: c.variant, token: c.token, p: c.p, reason: c.reason })),
  period: view.period,
};
const chain = chainReader(process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com");
for (const tamper of [false, true]) {
  const out = await verifyHour(t, hour, chain, tamper);
  console.log(tamper ? "tampered:" : "untouched:", out.state === "done" ? out.mode : out.state);
  if (out.state === "done")
    for (const c of out.checks) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.id}: ${c.detail}`);
}
