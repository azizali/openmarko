CREATE TABLE "seo"."site_search_pages" (
	"website_id" uuid NOT NULL,
	"url" text NOT NULL,
	"organization_id" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"position" double precision NOT NULL,
	"from" date NOT NULL,
	"to" date NOT NULL,
	CONSTRAINT "site_search_pages_website_id_url_pk" PRIMARY KEY("website_id","url")
);
--> statement-breakpoint
CREATE TABLE "seo"."site_search_queries" (
	"website_id" uuid NOT NULL,
	"url" text NOT NULL,
	"query" text NOT NULL,
	"organization_id" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"position" double precision NOT NULL,
	CONSTRAINT "site_search_queries_website_id_url_query_pk" PRIMARY KEY("website_id","url","query")
);
--> statement-breakpoint
ALTER TABLE "seo"."websites" ADD COLUMN "gsc_connection_id" uuid;--> statement-breakpoint
ALTER TABLE "seo"."websites" ADD COLUMN "gsc_property" text;--> statement-breakpoint
ALTER TABLE "seo"."websites" ADD COLUMN "search_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "seo"."site_search_pages" ADD CONSTRAINT "site_search_pages_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "seo"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_search_pages" ADD CONSTRAINT "site_search_pages_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_search_queries" ADD CONSTRAINT "site_search_queries_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "seo"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_search_queries" ADD CONSTRAINT "site_search_queries_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;