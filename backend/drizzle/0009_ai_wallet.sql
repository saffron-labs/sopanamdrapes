-- AI photo wallet: a prepaid rupee ledger. Recharges add money, each generated photo is charged when it starts,
-- and a photo that fails is refunded. The balance is the sum of amount_paise.
CREATE TABLE "wallet_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"amount_paise" integer NOT NULL,
	"item" text,
	"generation_id" uuid,
	"product_id" text,
	"label" text,
	"cost_usd" numeric(10, 4),
	"note" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_entries_kind" CHECK ("wallet_entries"."kind" in ('recharge', 'charge', 'refund', 'adjustment')),
	CONSTRAINT "wallet_entries_item" CHECK ("wallet_entries"."item" is null or "wallet_entries"."item" in ('saree', 'ornament')),
	CONSTRAINT "wallet_entries_sign" CHECK (
		("wallet_entries"."kind" in ('recharge', 'refund') and "wallet_entries"."amount_paise" > 0)
		or ("wallet_entries"."kind" = 'charge' and "wallet_entries"."amount_paise" <= 0)
		or ("wallet_entries"."kind" = 'adjustment' and "wallet_entries"."amount_paise" <> 0)
	)
);
--> statement-breakpoint
CREATE INDEX "wallet_entries_created_idx" ON "wallet_entries" ("created_at");
--> statement-breakpoint
-- One charge and at most one refund per generated photo, so a retry can never charge or refund twice.
CREATE UNIQUE INDEX "wallet_entries_generation_idx" ON "wallet_entries" ("kind", "generation_id") WHERE "generation_id" is not null;
--> statement-breakpoint
-- The ledger is append-only (forbid_mutation is from 0001): corrections are new "adjustment" rows.
CREATE TRIGGER wallet_entries_immutable BEFORE UPDATE OR DELETE ON wallet_entries FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
--> statement-breakpoint
CREATE TRIGGER wallet_entries_no_truncate BEFORE TRUNCATE ON wallet_entries FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation();
--> statement-breakpoint
ALTER TABLE "wallet_entries" ENABLE ROW LEVEL SECURITY;
