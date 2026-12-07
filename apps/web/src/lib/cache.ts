interface Entry {
  until: number;
  value: Promise<unknown>;
}

/**
 * A small in-memory cache for page loaders. Expired entries are dropped on every insert and the
 * size is capped, so requests for many different keys (say /hours/1, /hours/2, …) can't grow it
 * without bound. A failed load removes only its own entry.
 */
export function createCache(options: { max: number; now?: () => number }) {
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry>();

  function prune(at: number): void {
    for (const [key, entry] of entries) if (entry.until <= at) entries.delete(key);
    while (entries.size >= options.max) entries.delete(entries.keys().next().value!);
  }

  function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const at = now();
    const hit = entries.get(key);
    if (hit && hit.until > at) return hit.value as Promise<T>;
    entries.delete(key);
    prune(at);
    const value: Promise<T> = load().catch((error: unknown) => {
      if (entries.get(key)?.value === value) entries.delete(key);
      throw error;
    });
    entries.set(key, { until: at + ttlMs, value });
    return value;
  }

  return { cached, size: () => entries.size };
}
