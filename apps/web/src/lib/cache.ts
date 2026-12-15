interface Entry {
  /** The newest value loaded, when its load started, and until when it counts as fresh. */
  good?: { value: unknown; asked: number; until: number };
  /** The load in flight, and when it started. */
  loading?: { value: Promise<unknown>; asked: number };
}

export interface CacheOptions {
  /** Most entries kept; the oldest go first. */
  max: number;
  now?: () => number;
  /**
   * How long after a value expires it is still served at once while the new one loads behind it.
   * 0 (the default) makes the reader wait for the new value. A call can ask for its own.
   */
  staleMs?: number;
  /**
   * How long after a value expires it is kept, to answer with when a new load fails rather than
   * showing an error. At least `staleMs`.
   */
  keepMs?: number;
}

/**
 * A small in-memory cache for page loaders. A value is fresh for its ttl; after that, within
 * `staleMs`, readers get it at once while one new load runs behind them, and if that load fails
 * they keep getting it (a public RPC answering 429 for a while should not blank the page). Only
 * a key that has never loaded makes the reader wait for, or see, a failure. Expired entries are
 * dropped on every insert and the size is capped (least recently read first), so requests for many different keys (say
 * /hours/1, /hours/2, …) can't grow it without bound.
 */
export function createCache(options: CacheOptions) {
  const now = options.now ?? Date.now;
  const staleMs = options.staleMs ?? 0;
  const keepMs = Math.max(options.keepMs ?? 0, staleMs);
  const entries = new Map<string, Entry>();

  function prune(at: number): void {
    for (const [key, entry] of entries)
      if (entry.loading === undefined && (entry.good?.until ?? 0) + keepMs <= at)
        entries.delete(key);
    while (entries.size >= options.max) entries.delete(entries.keys().next().value!);
  }

  function startLoad<T>(key: string, entry: Entry, ttlMs: number, load: () => Promise<T>) {
    const asked = now();
    const value = load().then((v) => {
      if (entry.good === undefined || entry.good.asked <= asked)
        entry.good = { value: v, asked, until: asked + ttlMs };
      return v;
    });
    entry.loading = { value, asked };
    value.then(
      () => {
        if (entry.loading?.value === value) entry.loading = undefined;
      },
      () => {
        if (entry.loading?.value === value) entry.loading = undefined;
        // A failure removes only an entry that has nothing to show and no newer load running.
        if (entry.good === undefined && entry.loading === undefined && entries.get(key) === entry)
          entries.delete(key);
      },
    );
  }

  function cached<T>(
    key: string,
    ttlMs: number,
    load: () => Promise<T>,
    opts: { staleMs?: number } = {},
  ): Promise<T> {
    const at = now();
    let entry = entries.get(key);
    if (entry !== undefined) {
      // Least recently read goes first when full: keys read often (the warm-up's) keep their value.
      entries.delete(key);
      entries.set(key, entry);
    }
    if (entry?.good && entry.good.until > at) return Promise.resolve(entry.good.value as T);
    if (entry === undefined) {
      prune(at);
      entry = {};
      entries.set(key, entry);
    }
    // One load at a time per key, unless the one in flight has run past a ttl (a hung RPC).
    if (entry.loading === undefined || at - entry.loading.asked >= ttlMs)
      startLoad(key, entry, ttlMs, load);
    const loading = entry.loading!.value as Promise<T>;
    const good = entry.good;
    if (good === undefined) return loading;
    if (at - good.until < (opts.staleMs ?? staleMs)) {
      loading.catch(() => {});
      return Promise.resolve(good.value as T);
    }
    return loading.catch(() => good.value as T);
  }

  return { cached, size: () => entries.size };
}
