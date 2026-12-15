/**
 * Keeping the busiest pages' data warm, so the first visitor after a quiet spell doesn't wait for
 * a public Solana RPC (or see its 429) while the cache refills. Started from instrumentation.ts.
 */

/** Only a running production server with a database warms: never a build, dev, a test or edge. */
export function shouldWarm(env: Record<string, string | undefined>): boolean {
  return (
    env.NEXT_RUNTIME === "nodejs" &&
    env.NODE_ENV === "production" &&
    env.NEXT_PHASE !== "phase-production-build" &&
    Boolean(env.DATABASE_URL)
  );
}

/**
 * Runs `touch` now and then every `everyMs`, skipping a beat while the last one still runs and
 * swallowing failures (the cache already keeps the last good value). Returns a stop function.
 */
export function startWarmer(touch: () => Promise<unknown>, everyMs: number): () => void {
  let busy = false;
  const tick = () => {
    if (busy) return;
    busy = true;
    void touch()
      .catch(() => {})
      .finally(() => {
        busy = false;
      });
  };
  tick();
  const id = setInterval(tick, everyMs);
  // Never keep a process alive just to warm a cache.
  (id as { unref?: () => void }).unref?.();
  return () => clearInterval(id);
}
