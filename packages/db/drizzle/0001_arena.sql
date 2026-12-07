CREATE TABLE "arena_entries" (
	"t" bigint NOT NULL,
	"team" text NOT NULL,
	"authority" text NOT NULL,
	"ps" jsonb NOT NULL,
	"salt_hex" text NOT NULL,
	"commitment" text NOT NULL,
	"period_config_hash" text NOT NULL,
	"period_start_t" bigint NOT NULL,
	"seal_sig" text,
	"reveal_sig" text,
	"status" text NOT NULL,
	"error" text,
	CONSTRAINT "arena_entries_t_team_pk" PRIMARY KEY("t","team")
);
--> statement-breakpoint
CREATE TABLE "arena_rounds" (
	"t" bigint PRIMARY KEY NOT NULL,
	"tokens" jsonb NOT NULL,
	"universe_hash" text NOT NULL,
	"round_sig" text,
	"outcomes_sig" text,
	"candles_hash" text,
	"status" text NOT NULL,
	"error" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
