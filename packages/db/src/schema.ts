import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/** Epoch seconds as a JS number. */
const epoch = (name: string) => bigint(name, { mode: "number" });

export const periods = pgTable("periods", {
  id: serial("id").primaryKey(),
  configHash: text("config_hash").notNull(),
  preregSha: text("prereg_sha"),
  preregSig: text("prereg_sig"),
  startT: epoch("start_t"),
  official: boolean("official").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const batches = pgTable("batches", {
  t: epoch("t").primaryKey(),
  status: text("status").notNull(),
  periodId: integer("period_id"),
  universe: jsonb("universe"),
  snapshotRoot: text("snapshot_root"),
  callsRoot: text("calls_root"),
  lessonSetHashes: jsonb("lesson_set_hashes"),
  configHash: text("config_hash"),
  batchJson: text("batch_json"),
  batchHash: text("batch_hash"),
  memoSig: text("memo_sig"),
  committedAt: timestamp("committed_at", { withTimezone: true }),
  settledAt: timestamp("settled_at", { withTimezone: true }),
  settleHash: text("settle_hash"),
  settleSig: text("settle_sig"),
  error: text("error"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const snapshots = pgTable("snapshots", {
  id: serial("id").primaryKey(),
  t: epoch("t").notNull(),
  token: text("token").notNull(),
  kind: text("kind").notNull(),
  path: text("path").notNull(),
  fetchedAt: epoch("fetched_at").notNull(),
  status: integer("status").notNull(),
  bodySha256: text("body_sha256").notNull(),
  body: text("body").notNull(),
});

export const calls = pgTable(
  "calls",
  {
    t: epoch("t").notNull(),
    variant: text("variant").notNull(),
    analyst: text("analyst").notNull(),
    memory: boolean("memory").notNull(),
    token: text("token").notNull(),
    p: doublePrecision("p").notNull(),
    reason: text("reason").notNull(),
  },
  (table) => [primaryKey({ columns: [table.t, table.variant, table.token] })],
);

export const outcomes = pgTable(
  "outcomes",
  {
    t: epoch("t").notNull(),
    token: text("token").notNull(),
    pool: text("pool").notNull(),
    entry: doublePrecision("entry"),
    exit: doublePrecision("exit"),
    ret: doublePrecision("ret"),
    c: doublePrecision("c").notNull(),
    y: smallint("y"),
    void: boolean("void").notNull(),
    missingMinutes: integer("missing_minutes").notNull(),
    reason: text("reason"),
  },
  (table) => [primaryKey({ columns: [table.t, table.token] })],
);

export const lessons = pgTable("lessons", {
  id: serial("id").primaryKey(),
  analyst: text("analyst").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  text: text("text").notNull(),
  hash: text("hash").notNull(),
  sourceT: epoch("source_t").notNull(),
});

export const heartbeat = pgTable("heartbeat", {
  id: integer("id").primaryKey(),
  at: timestamp("at", { withTimezone: true }).notNull(),
  note: text("note").notNull(),
});

/** An hour's arena Round on chain and, later, its Outcomes. `tokens` is in Round order. */
export const arenaRounds = pgTable("arena_rounds", {
  t: epoch("t").primaryKey(),
  tokens: jsonb("tokens").notNull(),
  universeHash: text("universe_hash").notNull(),
  roundSig: text("round_sig"),
  outcomesSig: text("outcomes_sig"),
  candlesHash: text("candles_hash"),
  status: text("status").notNull(),
  error: text("error"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A worker-run team's entry for an hour. The salt is written before the seal is sent. */
export const arenaEntries = pgTable(
  "arena_entries",
  {
    t: epoch("t").notNull(),
    team: text("team").notNull(),
    authority: text("authority").notNull(),
    ps: jsonb("ps").notNull(),
    saltHex: text("salt_hex").notNull(),
    commitment: text("commitment").notNull(),
    periodConfigHash: text("period_config_hash").notNull(),
    periodStartT: epoch("period_start_t").notNull(),
    sealSig: text("seal_sig"),
    revealSig: text("reveal_sig"),
    status: text("status").notNull(),
    error: text("error"),
  },
  (table) => [primaryKey({ columns: [table.t, table.team] })],
);

/** What a buyer agent did with a team's calls for an hour: paid over x402, refused, or failed. */
export const buyerDecisions = pgTable(
  "buyer_decisions",
  {
    t: epoch("t").notNull(),
    buyer: text("buyer").notNull(),
    team: text("team").notNull(),
    /** The team's wallet: names can be registered by anyone, wallets cannot. */
    wallet: text("wallet").notNull(),
    decision: text("decision").notNull(),
    reason: text("reason"),
    amountUsdc: text("amount_usdc"),
    txSig: text("tx_sig"),
    /** Whether the bought calls hash to the team's seal on chain; null when nothing was bought. */
    verified: boolean("verified"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.t, table.buyer, table.team] })],
);
