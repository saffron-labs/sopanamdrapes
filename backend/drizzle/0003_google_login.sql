ALTER TABLE "customers" DROP CONSTRAINT "customers_phone_format";--> statement-breakpoint
ALTER TABLE "customers" ALTER COLUMN "phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "google_sub" text;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_google_sub_unique" UNIQUE("google_sub");--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_has_identity" CHECK ("customers"."phone" IS NOT NULL OR "customers"."google_sub" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_phone_format" CHECK ("customers"."phone" IS NULL OR "customers"."phone" ~ '^\+91[6-9][0-9]{9}$');