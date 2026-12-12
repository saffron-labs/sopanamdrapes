-- Ornaments get three photo slots (product, worn, close-up); the last two can be made by Higgsfield.
ALTER TABLE "ornaments" ADD COLUMN "shots" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
CREATE TABLE "ornament_generations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ornament_id" text NOT NULL REFERENCES "ornaments"("id") ON DELETE CASCADE,
	"shot" text NOT NULL,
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
	CONSTRAINT "ornament_generations_shot" CHECK ("ornament_generations"."shot" in ('product', 'worn', 'close')),
	CONSTRAINT "ornament_generations_status" CHECK ("ornament_generations"."status" in ('queued', 'in_progress', 'ready', 'failed', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE INDEX "ornament_generations_ornament_idx" ON "ornament_generations" ("ornament_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "ornament_generations_request_idx" ON "ornament_generations" ("request_id");
--> statement-breakpoint
CREATE INDEX "ornament_generations_pending_idx" ON "ornament_generations" ("status") WHERE "status" in ('queued', 'in_progress');
--> statement-breakpoint
ALTER TABLE "ornament_generations" ENABLE ROW LEVEL SECURITY;
