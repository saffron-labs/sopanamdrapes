-- Higgsfield "Generate missing views": one row per generated Styling Room photo, with its cost and approval state.
CREATE TABLE "view_generations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"saree_id" text NOT NULL REFERENCES "sarees"("id") ON DELETE CASCADE,
	"view" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"request_id" text,
	"model" text NOT NULL,
	"prompt" text NOT NULL,
	"source_urls" text[] DEFAULT '{}'::text[] NOT NULL,
	"result_url" text,
	"cost_usd" numeric(10, 4),
	"error" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "view_generations_view" CHECK ("view_generations"."view" in ('model', 'close', 'back', 'pallu', 'detail')),
	CONSTRAINT "view_generations_status" CHECK ("view_generations"."status" in ('queued', 'in_progress', 'ready', 'failed', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX "view_generations_saree_idx" ON "view_generations" ("saree_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "view_generations_request_idx" ON "view_generations" ("request_id");
--> statement-breakpoint
CREATE INDEX "view_generations_pending_idx" ON "view_generations" ("status") WHERE "status" in ('queued', 'in_progress');
--> statement-breakpoint
ALTER TABLE "view_generations" ENABLE ROW LEVEL SECURITY;
