CREATE TABLE "seo"."review_sync" (
	"location_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"synced_at" timestamp with time zone NOT NULL,
	"full_at" timestamp with time zone,
	"average" double precision,
	"total" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."reviews" (
	"location_id" uuid NOT NULL,
	"review_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"reviewer" text NOT NULL,
	"anonymous" boolean NOT NULL,
	"stars" smallint NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"reply_comment" text,
	"reply_updated_at" timestamp with time zone,
	"seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "reviews_location_id_review_id_pk" PRIMARY KEY("location_id","review_id")
);
--> statement-breakpoint
ALTER TABLE "seo"."review_sync" ADD CONSTRAINT "review_sync_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."review_sync" ADD CONSTRAINT "review_sync_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."reviews" ADD CONSTRAINT "reviews_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."reviews" ADD CONSTRAINT "reviews_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reviews_location_created" ON "seo"."reviews" USING btree ("location_id","created_at");--> statement-breakpoint
CREATE INDEX "reviews_location_stars" ON "seo"."reviews" USING btree ("location_id","stars");