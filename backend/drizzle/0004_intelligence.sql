CREATE TABLE "visitor_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"visitor_id" text NOT NULL,
	"first_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"landing_path" text DEFAULT '/' NOT NULL,
	"last_path" text DEFAULT '/' NOT NULL,
	"referrer" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'Direct' NOT NULL,
	"device" text DEFAULT 'desktop' NOT NULL,
	"is_new" boolean DEFAULT false NOT NULL,
	"pageviews" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"visitor_id" text NOT NULL,
	"type" text NOT NULL,
	"path" text DEFAULT '' NOT NULL,
	"pid" text,
	"label" text,
	"value_paise" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"phone" text NOT NULL,
	"via" text DEFAULT 'hold' NOT NULL,
	"visitor_id" text,
	"converted_at" timestamp with time zone,
	"order_value_paise" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE INDEX "vs_last_seen_idx" ON "visitor_sessions" USING btree ("last_seen");--> statement-breakpoint
CREATE INDEX "vs_first_seen_idx" ON "visitor_sessions" USING btree ("first_seen");--> statement-breakpoint
CREATE INDEX "ae_created_idx" ON "analytics_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ae_type_created_idx" ON "analytics_events" USING btree ("type","created_at");--> statement-breakpoint
CREATE INDEX "leads_created_idx" ON "leads" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "visitor_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "analytics_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "leads" ENABLE ROW LEVEL SECURITY;
