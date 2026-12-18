-- AI photos for the Styling Room's three style suggestions use the same job table as the five views:
-- view 'look_default' | 'look_light' | 'look_bridal' is the saree worn with that look's accessories.
ALTER TABLE "view_generations" DROP CONSTRAINT "view_generations_view";
--> statement-breakpoint
ALTER TABLE "view_generations" ADD CONSTRAINT "view_generations_view" CHECK ("view_generations"."view" in ('model', 'close', 'back', 'pallu', 'detail', 'look_default', 'look_light', 'look_bridal'));
