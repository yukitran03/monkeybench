import { connectDb, createRepo, type Repo } from "@monkeybench/db";
import { createCache } from "./cache";

let repo: Repo | null | undefined;

/** The read-only repository, or null when DATABASE_URL is not set (the site then shows empty states). */
export function getRepo(): Repo | null {
  if (repo !== undefined) return repo;
  const url = process.env.DATABASE_URL;
  repo = url ? createRepo(connectDb(url, 3).db) : null;
  return repo;
}

/**
 * Reuses a loader's result for `ttlMs`, so a busy page doesn't rescore 1,000 monkeys per request.
 * For 15 minutes past that a reader gets the last value at once while a new one loads, and for a
 * day it is what the page shows if the chain or the database can't be read. Kept on globalThis so
 * the pages and the background warm-up (instrumentation.ts) share one cache even if the bundler
 * gives them separate copies of this module.
 */
const shared = globalThis as typeof globalThis & {
  __mbCache?: ReturnType<typeof createCache>;
};
shared.__mbCache ??= createCache({ max: 500, staleMs: 15 * 60_000, keepMs: 24 * 3600_000 });
export const { cached } = shared.__mbCache;
