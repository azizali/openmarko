CREATE TABLE "seo"."review_drafts" (
	"location_id" uuid NOT NULL,
	"review_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"body" text NOT NULL,
	"by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_drafts_location_id_review_id_pk" PRIMARY KEY("location_id","review_id")
);
--> statement-breakpoint
ALTER TABLE "seo"."review_drafts" ADD CONSTRAINT "review_drafts_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."review_drafts" ADD CONSTRAINT "review_drafts_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;