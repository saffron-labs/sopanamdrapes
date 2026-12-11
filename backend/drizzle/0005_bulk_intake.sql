-- Bulk saree upload: Styling Room view slots, intake metadata, and drafts that may wait for a price.
ALTER TABLE "sarees" ADD COLUMN "views" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "sarees" ADD COLUMN "intake" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "sarees" DROP CONSTRAINT "sarees_mrp_positive";
--> statement-breakpoint
ALTER TABLE "sarees" ADD CONSTRAINT "sarees_mrp_positive" CHECK ("sarees"."mrp_paise" > 0 OR "sarees"."status" <> 'active');
