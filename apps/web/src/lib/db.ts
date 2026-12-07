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

/** Reuses a loader's result for `ttlMs`, so a busy page doesn't rescore 1,000 monkeys per request. */
export const { cached } = createCache({ max: 500 });
