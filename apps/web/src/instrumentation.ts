/** Runs once when the server starts: keeps the busiest pages' data warm (lib/warm.ts). */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { shouldWarm, startWarmer } = await import("./lib/warm");
  if (!shouldWarm(process.env)) return;
  const { warmPages } = await import("./lib/warm-pages");
  startWarmer(warmPages, 30_000);
}
