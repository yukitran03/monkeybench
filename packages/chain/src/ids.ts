import { address } from "@solana/kit";

/** Monkeybench Seal on devnet (see programs/monkeybench). */
export const PROGRAM_ID = address("3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La");
/** The committer wallet, baked into the program: it opens periods and settles hours. */
export const ADMIN = address("2CLmCLbpvFqGYTxd9Dkv3CAEjwSJNu2qzWGzed2uHvRr");
export const SYSTEM_PROGRAM = address("11111111111111111111111111111111");

/** Anchor instruction discriminators, as in programs/idl/monkeybench.json. */
export const IX = {
  openPeriod: [96, 65, 78, 238, 54, 186, 35, 168],
  registerEntrant: [60, 75, 79, 102, 107, 175, 142, 200],
  seal: [102, 202, 171, 163, 27, 152, 105, 242],
  settle: [175, 42, 185, 87, 144, 131, 102, 212],
} as const;

/** Anchor account discriminators, as in programs/idl/monkeybench.json. */
export const ACCOUNT = {
  Entrant: [64, 36, 220, 184, 151, 231, 35, 210],
  Period: [238, 24, 19, 43, 114, 210, 252, 212],
  Seal: [162, 149, 250, 10, 100, 125, 36, 168],
  Settlement: [55, 11, 219, 33, 36, 136, 40, 182],
} as const;
