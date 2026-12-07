/** Time source, injectable so tests can move through an hour in a few milliseconds. */
export interface Clock {
  nowSec(): number;
}

export const systemClock: Clock = { nowSec: () => Math.floor(Date.now() / 1000) };
