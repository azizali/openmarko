ALTER TABLE "seo"."places" ADD COLUMN "topics" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "seo"."places" ADD COLUMN "details_at" timestamp with time zone;