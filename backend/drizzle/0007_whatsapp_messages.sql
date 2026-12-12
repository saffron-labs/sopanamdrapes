-- WhatsApp order-stage messages: per-stage switches and template names, plus a send log.
CREATE TABLE "whatsapp_templates" (
	"stage" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"template_name" text DEFAULT '' NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_templates_stage" CHECK ("whatsapp_templates"."stage" in ('booked', 'packed', 'shipped', 'delivered', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "whatsapp_messages" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"order_id" uuid REFERENCES "orders"("id") ON DELETE SET NULL,
	"order_number" text DEFAULT '' NOT NULL,
	"stage" text NOT NULL,
	"to_phone" text NOT NULL,
	"status" text NOT NULL,
	"wa_message_id" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_messages_status" CHECK ("whatsapp_messages"."status" in ('sent', 'failed'))
);
--> statement-breakpoint
CREATE INDEX "wa_messages_created_idx" ON "whatsapp_messages" ("created_at");
--> statement-breakpoint
CREATE INDEX "wa_messages_order_idx" ON "whatsapp_messages" ("order_id", "stage");
--> statement-breakpoint
ALTER TABLE "whatsapp_templates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ENABLE ROW LEVEL SECURITY;
