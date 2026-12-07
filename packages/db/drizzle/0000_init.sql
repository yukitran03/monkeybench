CREATE TABLE "batches" (
	"t" bigint PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"period_id" integer,
	"universe" jsonb,
	"snapshot_root" text,
	"calls_root" text,
	"lesson_set_hashes" jsonb,
	"config_hash" text,
	"batch_json" text,
	"batch_hash" text,
	"memo_sig" text,
	"committed_at" timestamp with time zone,
	"settled_at" timestamp with time zone,
	"settle_hash" text,
	"settle_sig" text,
	"error" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calls" (
	"t" bigint NOT NULL,
	"variant" text NOT NULL,
	"analyst" text NOT NULL,
	"memory" boolean NOT NULL,
	"token" text NOT NULL,
	"p" double precision NOT NULL,
	"reason" text NOT NULL,
	CONSTRAINT "calls_t_variant_token_pk" PRIMARY KEY("t","variant","token")
);
--> statement-breakpoint
CREATE TABLE "heartbeat" (
	"id" integer PRIMARY KEY NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"note" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" serial PRIMARY KEY NOT NULL,
	"analyst" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"text" text NOT NULL,
	"hash" text NOT NULL,
	"source_t" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outcomes" (
	"t" bigint NOT NULL,
	"token" text NOT NULL,
	"pool" text NOT NULL,
	"entry" double precision,
	"exit" double precision,
	"ret" double precision,
	"c" double precision NOT NULL,
	"y" smallint,
	"void" boolean NOT NULL,
	"missing_minutes" integer NOT NULL,
	"reason" text,
	CONSTRAINT "outcomes_t_token_pk" PRIMARY KEY("t","token")
);
--> statement-breakpoint
CREATE TABLE "periods" (
	"id" serial PRIMARY KEY NOT NULL,
	"config_hash" text NOT NULL,
	"prereg_sha" text,
	"prereg_sig" text,
	"start_t" bigint,
	"official" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"t" bigint NOT NULL,
	"token" text NOT NULL,
	"kind" text NOT NULL,
	"path" text NOT NULL,
	"fetched_at" bigint NOT NULL,
	"status" integer NOT NULL,
	"body_sha256" text NOT NULL,
	"body" text NOT NULL
);
