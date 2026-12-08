import { address } from "@solana/kit";

/** Monkeybench Seal on devnet (see programs/monkeybench). */
export const PROGRAM_ID = address("3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La");
/** The committer wallet, baked into the program: it opens periods and settles hours. */
export const ADMIN = address("2CLmCLbpvFqGYTxd9Dkv3CAEjwSJNu2qzWGzed2uHvRr");
export const SYSTEM_PROGRAM = address("11111111111111111111111111111111");
export const COMPUTE_BUDGET_PROGRAM = address("ComputeBudget111111111111111111111111111111");
/** Circle's USDC on devnet: what the buyers pay the teams in, over x402. */
export const USDC_DEVNET = address("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
/** Solana devnet as x402 names it (CAIP-2). */
export const X402_DEVNET = "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";

/** Anchor instruction discriminators, as in programs/idl/monkeybench.json. */
export const IX = {
  openPeriod: [96, 65, 78, 238, 54, 186, 35, 168],
  registerEntrant: [60, 75, 79, 102, 107, 175, 142, 200],
  seal: [102, 202, 171, 163, 27, 152, 105, 242],
  settle: [175, 42, 185, 87, 144, 131, 102, 212],
  openRound: [66, 235, 123, 240, 8, 35, 185, 159],
  postOutcomes: [230, 131, 232, 84, 77, 181, 197, 175],
  openScorecard: [111, 222, 118, 252, 81, 52, 110, 69],
  reveal: [9, 35, 59, 190, 167, 249, 76, 115],
  forfeit: [80, 154, 237, 158, 244, 198, 154, 9],
} as const;

/** Anchor account discriminators, as in programs/idl/monkeybench.json. */
export const ACCOUNT = {
  Entrant: [64, 36, 220, 184, 151, 231, 35, 210],
  Period: [238, 24, 19, 43, 114, 210, 252, 212],
  Seal: [162, 149, 250, 10, 100, 125, 36, 168],
  Settlement: [55, 11, 219, 33, 36, 136, 40, 182],
  Round: [87, 127, 165, 51, 73, 78, 116, 174],
  Outcomes: [121, 149, 210, 40, 236, 181, 183, 46],
  Entry: [63, 18, 152, 113, 215, 246, 221, 250],
  Scorecard: [168, 205, 6, 163, 21, 37, 32, 233],
} as const;
