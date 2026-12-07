import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";
import * as schema from "./schema";

/** A Drizzle database over the Monkeybench schema, backed by Postgres or PGlite. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Connects to Postgres without touching the schema: for readers such as the website. */
export function connectDb(databaseUrl: string, max = 5): { db: Db; close: () => Promise<void> } {
  const pool = new pg.Pool({ connectionString: databaseUrl, max });
  return { db: drizzlePg(pool, { schema }), close: () => pool.end() };
}
