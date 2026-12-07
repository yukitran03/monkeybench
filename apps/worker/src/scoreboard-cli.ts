import { computeScoreboard } from "@monkeybench/core";
import { createRepo, scoreRows } from "@monkeybench/db";
import { createDb } from "@monkeybench/db/migrate";

// Prints the scoreboard of the current (or given) period as JSON.
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const { db, close } = await createDb(url);
const repo = createRepo(db);
const periodId = process.argv[2] ? Number(process.argv[2]) : (await repo.currentPeriod())?.id;
if (periodId === undefined) {
  console.error("no period yet");
  process.exit(1);
}
console.log(
  JSON.stringify({ periodId, ...computeScoreboard(await scoreRows(repo, periodId)) }, null, 2),
);
await close();
