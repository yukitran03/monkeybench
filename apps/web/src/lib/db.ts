import { connectDb, createRepo, type Repo } from "@monkeybench/db";

let repo: Repo | null | undefined;

/** The read-only repository, or null when DATABASE_URL is not set (the site then shows empty states). */
export function getRepo(): Repo | null {
  if (repo !== undefined) return repo;
  const url = process.env.DATABASE_URL;
  repo = url ? createRepo(connectDb(url, 3).db) : null;
  return repo;
}

const cache = new Map<string, { until: number; value: Promise<unknown> }>();

/** Reuses a loader's result for `ttlMs`, so a busy page doesn't rescore 1,000 monkeys per request. */
export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T>;
  const value = load().catch((error: unknown) => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, { until: now + ttlMs, value });
  return value;
}
