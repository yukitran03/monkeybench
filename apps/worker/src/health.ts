const MAX_BEAT_AGE_SEC = 120;

export interface HealthReport {
  ok: boolean;
  lastBeatAgeSec: number | null;
  nextT: number;
}

/** Healthy while the loop has ticked in the last two minutes. */
export function healthReport(
  lastBeat: { at: Date; note?: string } | undefined,
  nowSec: number,
): HealthReport {
  const age = lastBeat === undefined ? null : nowSec - Math.floor(lastBeat.at.getTime() / 1000);
  return {
    ok: age !== null && age <= MAX_BEAT_AGE_SEC,
    lastBeatAgeSec: age,
    nextT: Math.floor(nowSec / 3600) * 3600 + 3600,
  };
}
