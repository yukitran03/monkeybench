CREATE TABLE "buyer_decisions" (
	"t" bigint NOT NULL,
	"buyer" text NOT NULL,
	"team" text NOT NULL,
	"wallet" text NOT NULL,
	"decision" text NOT NULL,
	"reason" text,
	"amount_usdc" text,
	"tx_sig" text,
	"verified" boolean,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "buyer_decisions_t_buyer_team_pk" PRIMARY KEY("t","buyer","team")
);
