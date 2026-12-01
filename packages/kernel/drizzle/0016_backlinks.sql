CREATE TABLE "seo"."backlink_broken" (
	"check_id" uuid NOT NULL,
	"url" text NOT NULL,
	"status_code" smallint,
	"from" jsonb NOT NULL,
	"sites" integer NOT NULL,
	CONSTRAINT "backlink_broken_check_id_url_pk" PRIMARY KEY("check_id","url")
);
--> statement-breakpoint
CREATE TABLE "seo"."backlink_links" (
	"check_id" uuid NOT NULL,
	"target" text NOT NULL,
	"from_url" text NOT NULL,
	"to_url" text NOT NULL,
	"domain" text NOT NULL,
	"title" text,
	"anchor" text,
	"dofollow" boolean NOT NULL,
	"rank" smallint,
	"first_seen" timestamp with time zone,
	CONSTRAINT "backlink_links_check_id_target_from_url_to_url_pk" PRIMARY KEY("check_id","target","from_url","to_url")
);
--> statement-breakpoint
CREATE TABLE "seo"."backlink_reads" (
	"check_id" uuid NOT NULL,
	"target" text NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"you" boolean NOT NULL,
	"full" boolean NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"rank" smallint,
	"referring_domains" integer NOT NULL,
	"backlinks" integer,
	"broken_backlinks" integer,
	CONSTRAINT "backlink_reads_check_id_target_pk" PRIMARY KEY("check_id","target")
);
--> statement-breakpoint
CREATE TABLE "seo"."backlink_rivals" (
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"name" text NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "backlink_rivals_location_id_domain_pk" PRIMARY KEY("location_id","domain")
);
--> statement-breakpoint
CREATE TABLE "seo"."backlink_sites" (
	"check_id" uuid NOT NULL,
	"target" text NOT NULL,
	"domain" text NOT NULL,
	"rank" smallint,
	"backlinks" integer,
	"first_seen" timestamp with time zone,
	"spam_score" smallint,
	CONSTRAINT "backlink_sites_check_id_target_domain_pk" PRIMARY KEY("check_id","target","domain")
);
--> statement-breakpoint
ALTER TABLE "seo"."backlink_broken" ADD CONSTRAINT "backlink_broken_check_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."backlink_links" ADD CONSTRAINT "backlink_links_check_id_target_backlink_reads_check_id_target_fk" FOREIGN KEY ("check_id","target") REFERENCES "seo"."backlink_reads"("check_id","target") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."backlink_reads" ADD CONSTRAINT "backlink_reads_check_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."backlink_reads" ADD CONSTRAINT "backlink_reads_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."backlink_reads" ADD CONSTRAINT "backlink_reads_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."backlink_rivals" ADD CONSTRAINT "backlink_rivals_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."backlink_rivals" ADD CONSTRAINT "backlink_rivals_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."backlink_sites" ADD CONSTRAINT "backlink_sites_check_id_target_backlink_reads_check_id_target_fk" FOREIGN KEY ("check_id","target") REFERENCES "seo"."backlink_reads"("check_id","target") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "backlink_reads_location" ON "seo"."backlink_reads" USING btree ("location_id","target","checked_at");
--> statement-breakpoint
-- DataForSEO now also reads backlinks (site.backlinks). A Connection keeps the capabilities it was made with, so the
-- ones made before this get it here.
UPDATE "integrations"."connections" SET "capabilities" = array_append("capabilities", 'site.backlinks') WHERE "provider_id" = 'dataforseo' AND NOT ("capabilities" @> ARRAY['site.backlinks']::text[]);
