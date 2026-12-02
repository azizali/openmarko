ALTER TABLE "seo"."profile_metrics" ADD COLUMN "messages" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "seo"."profile_metrics" ADD COLUMN "bookings" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "seo"."profile_metrics" ADD COLUMN "impressions_maps_mobile" integer;--> statement-breakpoint
ALTER TABLE "seo"."profile_metrics" ADD COLUMN "impressions_search_mobile" integer;