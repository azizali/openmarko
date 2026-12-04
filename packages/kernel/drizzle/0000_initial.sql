-- pgvector for knowledge bases: 0.8.0 on Neon and in development (docker-compose.dev.yml).
CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE SCHEMA "ai";
--> statement-breakpoint
CREATE SCHEMA "automation";
--> statement-breakpoint
CREATE SCHEMA "billing";
--> statement-breakpoint
CREATE SCHEMA "integrations";
--> statement-breakpoint
CREATE SCHEMA "knowledge";
--> statement-breakpoint
CREATE SCHEMA "seo";
--> statement-breakpoint
CREATE SCHEMA "core";
--> statement-breakpoint
CREATE TABLE "ai"."assistants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"model" text,
	"knowledge_base_ids" uuid[] DEFAULT '{}' NOT NULL,
	"widget" jsonb DEFAULT '{"enabled":false,"allowedOrigins":[],"greeting":"Hi! How can I help?","accent":"#db2777"}'::jsonb NOT NULL,
	"builtin" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai"."conversations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"assistant_id" uuid,
	"title" text DEFAULT 'New conversation' NOT NULL,
	"model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai"."messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"conversation_id" uuid NOT NULL,
	"role" text NOT NULL,
	"parts" jsonb NOT NULL,
	"model_id" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"cost_micros" bigint,
	"sources" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "automation"."runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"trigger" text NOT NULL,
	"status" text NOT NULL,
	"progress" double precision DEFAULT 0 NOT NULL,
	"expected_sec" integer,
	"target_type" text,
	"target_id" uuid,
	"schedule_id" uuid,
	"created_by" text,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	"error" text,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "automation"."schedules" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"job_id" text NOT NULL,
	"target_type" text,
	"target_id" uuid,
	"every" text NOT NULL,
	"at" text,
	"paused" boolean DEFAULT false NOT NULL,
	"next_run_at" timestamp with time zone NOT NULL,
	"last_run_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "automation"."tasks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"kind" text NOT NULL,
	"feature_id" text NOT NULL,
	"action" text NOT NULL,
	"status" text NOT NULL,
	"title" text NOT NULL,
	"why" text,
	"impact" text,
	"target_type" text,
	"target_id" uuid,
	"source_type" text,
	"source_id" uuid,
	"preview" jsonb,
	"payload" jsonb NOT NULL,
	"revert" jsonb,
	"autopilot" boolean DEFAULT false NOT NULL,
	"created_by_type" text NOT NULL,
	"created_by" text,
	"applied_by" text,
	"applied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing"."entitlement_overrides" (
	"organization_id" text NOT NULL,
	"key" text NOT NULL,
	"value" bigint,
	"reason" text NOT NULL,
	"expires_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entitlement_overrides_organization_id_key_pk" PRIMARY KEY("organization_id","key")
);
--> statement-breakpoint
CREATE TABLE "billing"."plan_entitlements" (
	"plan_id" text NOT NULL,
	"key" text NOT NULL,
	"value" bigint,
	CONSTRAINT "plan_entitlements_plan_id_key_pk" PRIMARY KEY("plan_id","key")
);
--> statement-breakpoint
CREATE TABLE "billing"."plan_meters" (
	"plan_id" text NOT NULL,
	"meter" text NOT NULL,
	"included" bigint,
	"overage" text NOT NULL,
	"unit_price_micros" bigint,
	CONSTRAINT "plan_meters_plan_id_meter_pk" PRIMARY KEY("plan_id","meter")
);
--> statement-breakpoint
CREATE TABLE "billing"."plan_prices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"plan_id" text NOT NULL,
	"interval" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"currency" text DEFAULT 'usd' NOT NULL,
	"provider_price_id" text,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing"."plans" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing"."subscriptions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"price_id" uuid,
	"status" text NOT NULL,
	"provider" text NOT NULL,
	"provider_customer_id" text,
	"provider_subscription_id" text,
	"current_period_start" timestamp with time zone,
	"current_period_end" timestamp with time zone,
	"cancel_at" timestamp with time zone,
	"canceled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_provider_subscription_id_unique" UNIQUE("provider_subscription_id")
);
--> statement-breakpoint
CREATE TABLE "billing"."usage_events" (
	"id" uuid NOT NULL,
	"organization_id" text NOT NULL,
	"meter" text NOT NULL,
	"quantity" bigint NOT NULL,
	"cost_micros" bigint NOT NULL,
	"provider" text NOT NULL,
	"mode" text NOT NULL,
	"run_id" uuid,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"meta" jsonb,
	CONSTRAINT "usage_events_id_occurred_at_pk" PRIMARY KEY("id","occurred_at")
);
--> statement-breakpoint
CREATE TABLE "integrations"."connections" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text,
	"provider_id" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text,
	"external_id" text,
	"label" text NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL,
	"status_note" text,
	"capabilities" text[] NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"mode" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "integrations"."credentials" (
	"connection_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text,
	"ciphertext" "bytea" NOT NULL,
	"wrapped_key" "bytea" NOT NULL,
	"key_version" text NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"rotated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "integrations"."provider_originals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider_id" text NOT NULL,
	"capability" text NOT NULL,
	"ref" text NOT NULL,
	"organization_id" text,
	"file_key" text NOT NULL,
	"bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrations"."webhook_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider_id" text NOT NULL,
	"external_id" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"payload" jsonb NOT NULL,
	"processed_at" timestamp with time zone,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "knowledge"."bases" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"embedding_model" text NOT NULL,
	"dimensions" integer NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge"."chunks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"base_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"ordinal" integer NOT NULL,
	"text" text NOT NULL,
	"tokens" integer NOT NULL,
	"dimensions" integer NOT NULL,
	"embedding" vector NOT NULL,
	"tsv" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', text)) STORED
);
--> statement-breakpoint
CREATE TABLE "knowledge"."documents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"base_id" uuid NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"source_url" text,
	"source" "bytea",
	"size_bytes" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"error" text,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"tokens" integer DEFAULT 0 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."ai_answers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"check_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"engine" text NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"named_you" boolean NOT NULL,
	"your_position" smallint,
	"excerpt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."ai_citations" (
	"answer_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"domain" text NOT NULL,
	"url" text NOT NULL,
	CONSTRAINT "ai_citations_answer_id_position_pk" PRIMARY KEY("answer_id","position")
);
--> statement-breakpoint
CREATE TABLE "seo"."ai_mentions" (
	"answer_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"name" text NOT NULL,
	"place_id" uuid,
	CONSTRAINT "ai_mentions_answer_id_position_pk" PRIMARY KEY("answer_id","position")
);
--> statement-breakpoint
CREATE TABLE "seo"."audit_issues" (
	"check_id" uuid NOT NULL,
	"code" text NOT NULL,
	"count" integer NOT NULL,
	"items" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "audit_issues_check_id_code_pk" PRIMARY KEY("check_id","code")
);
--> statement-breakpoint
CREATE TABLE "seo"."audit_links" (
	"check_id" uuid NOT NULL,
	"from_url" text NOT NULL,
	"to_url" text NOT NULL,
	"anchor" text,
	CONSTRAINT "audit_links_check_id_from_url_to_url_pk" PRIMARY KEY("check_id","from_url","to_url")
);
--> statement-breakpoint
CREATE TABLE "seo"."audit_pages" (
	"check_id" uuid NOT NULL,
	"url" text NOT NULL,
	"status_code" smallint NOT NULL,
	"depth" smallint,
	"title" text,
	"h1" text,
	"word_count" integer,
	"load_ms" integer,
	"issues" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "audit_pages_check_id_url_pk" PRIMARY KEY("check_id","url")
);
--> statement-breakpoint
CREATE TABLE "seo"."checks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"run_id" uuid,
	"queue" text NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	"error" text,
	"queued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "seo"."competitor_overrides" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"place_id" uuid NOT NULL,
	"action" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."key_page_keywords" (
	"keyword_id" uuid PRIMARY KEY NOT NULL,
	"key_page_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."key_pages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"path" text NOT NULL,
	"status" text DEFAULT 'key' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."keyword_metrics" (
	"id" uuid PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"country_code" text NOT NULL,
	"language_code" text NOT NULL,
	"monthly_searches" integer,
	"cpc" double precision,
	"competition" double precision,
	"trend" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"refreshed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."keywords" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"term" text NOT NULL,
	"metric_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"maps" boolean DEFAULT true NOT NULL,
	"organic" boolean DEFAULT true NOT NULL,
	"source" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."locations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"website_id" uuid,
	"place_id" uuid,
	"name" text NOT NULL,
	"address" text,
	"city" text,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"country_code" text DEFAULT 'US' NOT NULL,
	"language_code" text DEFAULT 'en' NOT NULL,
	"services" text[] DEFAULT '{}'::text[] NOT NULL,
	"categories" text[] DEFAULT '{}'::text[] NOT NULL,
	"cities" text[] DEFAULT '{}'::text[] NOT NULL,
	"takes_emergencies" boolean,
	"status" text NOT NULL,
	"grid_size" smallint DEFAULT 7 NOT NULL,
	"grid_radius_m" integer DEFAULT 3000 NOT NULL,
	"check_every" text DEFAULT 'weekly' NOT NULL,
	"engines" text[] DEFAULT '{chatgpt,google_ai,perplexity}'::text[] NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."map_points" (
	"scan_id" uuid NOT NULL,
	"idx" smallint NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"your_rank" smallint,
	"ranking" uuid[] NOT NULL,
	CONSTRAINT "map_points_scan_id_idx_pk" PRIMARY KEY("scan_id","idx")
);
--> statement-breakpoint
CREATE TABLE "seo"."map_scans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"check_id" uuid NOT NULL,
	"keyword_id" uuid NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"grid_size" smallint NOT NULL,
	"radius_m" integer NOT NULL,
	"center_lat" double precision NOT NULL,
	"center_lng" double precision NOT NULL,
	"your_top3_spots" smallint NOT NULL,
	"your_avg_position" double precision NOT NULL,
	"your_door_position" smallint
);
--> statement-breakpoint
CREATE TABLE "seo"."map_standings" (
	"scan_id" uuid NOT NULL,
	"place_id" uuid NOT NULL,
	"top3_spots" smallint NOT NULL,
	"avg_position" double precision NOT NULL,
	"door_position" smallint,
	"best_side" text,
	"worst_side" text,
	CONSTRAINT "map_standings_scan_id_place_id_pk" PRIMARY KEY("scan_id","place_id")
);
--> statement-breakpoint
CREATE TABLE "seo"."place_categories" (
	"name" text PRIMARY KEY NOT NULL,
	"businesses" integer DEFAULT 0 NOT NULL,
	"stub" boolean DEFAULT false NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."place_cities" (
	"code" integer PRIMARY KEY NOT NULL,
	"country_code" text NOT NULL,
	"label" text NOT NULL,
	"city" text NOT NULL,
	"region" text,
	"type" text NOT NULL,
	"stub" boolean DEFAULT false NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."place_snapshots" (
	"place_id" uuid NOT NULL,
	"observed_on" date NOT NULL,
	"rating" double precision,
	"review_count" integer,
	"photo_count" integer,
	"is_claimed" boolean,
	"source" text NOT NULL,
	CONSTRAINT "place_snapshots_place_id_observed_on_pk" PRIMARY KEY("place_id","observed_on")
);
--> statement-breakpoint
CREATE TABLE "seo"."places" (
	"id" uuid PRIMARY KEY NOT NULL,
	"google_place_id" text NOT NULL,
	"cid" text,
	"name" text NOT NULL,
	"primary_category" text,
	"categories" text[] DEFAULT '{}'::text[] NOT NULL,
	"address" text,
	"lat" double precision,
	"lng" double precision,
	"domain" text,
	"phone" text,
	"topics" text[] DEFAULT '{}'::text[] NOT NULL,
	"details_at" timestamp with time zone,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."profile_links" (
	"location_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"connection_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviews_synced_at" timestamp with time zone,
	"reviews_full_at" timestamp with time zone,
	"average" double precision,
	"total" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."profile_metrics" (
	"location_id" uuid NOT NULL,
	"day" date NOT NULL,
	"organization_id" text NOT NULL,
	"calls" integer NOT NULL,
	"website_clicks" integer NOT NULL,
	"direction_requests" integer NOT NULL,
	"messages" integer DEFAULT 0 NOT NULL,
	"bookings" integer DEFAULT 0 NOT NULL,
	"impressions_maps" integer NOT NULL,
	"impressions_search" integer NOT NULL,
	"impressions_maps_mobile" integer NOT NULL,
	"impressions_search_mobile" integer NOT NULL,
	CONSTRAINT "profile_metrics_location_id_day_pk" PRIMARY KEY("location_id","day")
);
--> statement-breakpoint
CREATE TABLE "seo"."profile_search_terms" (
	"location_id" uuid NOT NULL,
	"month" date NOT NULL,
	"term" text NOT NULL,
	"organization_id" text NOT NULL,
	"impressions" integer NOT NULL,
	CONSTRAINT "profile_search_terms_location_id_month_term_pk" PRIMARY KEY("location_id","month","term")
);
--> statement-breakpoint
CREATE TABLE "seo"."provider_tasks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"check_id" uuid NOT NULL,
	"external_task_id" text NOT NULL,
	"target" jsonb NOT NULL,
	"status" text NOT NULL,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	"raw" jsonb,
	"error" text,
	"posted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"received_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "seo"."questions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"text" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"source" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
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
	"reply_auto" boolean DEFAULT false NOT NULL,
	"seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "reviews_location_id_review_id_pk" PRIMARY KEY("location_id","review_id")
);
--> statement-breakpoint
CREATE TABLE "seo"."serp_items" (
	"result_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"domain" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"item_type" text NOT NULL,
	"place_id" uuid,
	CONSTRAINT "serp_items_result_id_position_pk" PRIMARY KEY("result_id","position")
);
--> statement-breakpoint
CREATE TABLE "seo"."serp_results" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"check_id" uuid NOT NULL,
	"keyword_id" uuid NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"your_position" smallint,
	"your_url" text,
	"has_map_pack" boolean NOT NULL,
	"has_ai_overview" boolean NOT NULL,
	"ai_overview_cites_you" boolean NOT NULL,
	"people_also_ask" text[] DEFAULT '{}'::text[] NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."site_audits" (
	"check_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"pages_crawled" integer NOT NULL,
	"health" smallint NOT NULL,
	"home_url" text NOT NULL,
	"schema_types" text[] DEFAULT '{}'::text[] NOT NULL,
	"phones" text[] DEFAULT '{}'::text[] NOT NULL,
	"blocked_bots" text[] DEFAULT '{}'::text[] NOT NULL,
	"llms_txt" boolean NOT NULL
);
--> statement-breakpoint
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
CREATE TABLE "seo"."todos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"location_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"helps" text NOT NULL,
	"title" text NOT NULL,
	"why" text NOT NULL,
	"evidence" jsonb NOT NULL,
	"payload" jsonb NOT NULL,
	"fingerprint" text NOT NULL,
	"status" text NOT NULL,
	"score" double precision DEFAULT 0 NOT NULL,
	"check_id" uuid,
	"task_id" uuid,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo"."websites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"domain" text NOT NULL,
	"gsc_connection_id" uuid,
	"gsc_property" text,
	"search_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."settings" (
	"scope_type" text NOT NULL,
	"scope_id" text NOT NULL,
	"namespace" text NOT NULL,
	"value" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settings_scope_type_scope_id_namespace_pk" PRIMARY KEY("scope_type","scope_id","namespace")
);
--> statement-breakpoint
CREATE TABLE "core"."activity" (
	"id" uuid NOT NULL,
	"organization_id" text,
	"actor_type" text NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text,
	"summary" text NOT NULL,
	"data" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activity_id_created_at_pk" PRIMARY KEY("id","created_at")
);
--> statement-breakpoint
CREATE TABLE "core"."outbox" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event" text NOT NULL,
	"organization_id" text,
	"payload" jsonb NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."outbox_handled" (
	"event_id" uuid NOT NULL,
	"handler" text NOT NULL,
	"handled_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_handled_event_id_handler_pk" PRIMARY KEY("event_id","handler")
);
--> statement-breakpoint
ALTER TABLE "ai"."assistants" ADD CONSTRAINT "assistants_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai"."conversations" ADD CONSTRAINT "conversations_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai"."conversations" ADD CONSTRAINT "conversations_assistant_id_assistants_id_fk" FOREIGN KEY ("assistant_id") REFERENCES "ai"."assistants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai"."messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "ai"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automation"."runs" ADD CONSTRAINT "runs_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automation"."runs" ADD CONSTRAINT "runs_schedule_id_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "automation"."schedules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automation"."schedules" ADD CONSTRAINT "schedules_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automation"."tasks" ADD CONSTRAINT "tasks_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."entitlement_overrides" ADD CONSTRAINT "entitlement_overrides_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."plan_entitlements" ADD CONSTRAINT "plan_entitlements_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "billing"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."plan_meters" ADD CONSTRAINT "plan_meters_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "billing"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."plan_prices" ADD CONSTRAINT "plan_prices_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "billing"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."subscriptions" ADD CONSTRAINT "subscriptions_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."subscriptions" ADD CONSTRAINT "subscriptions_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "billing"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."usage_events" ADD CONSTRAINT "usage_events_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD CONSTRAINT "connections_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integrations"."credentials" ADD CONSTRAINT "credentials_connection_id_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "integrations"."connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integrations"."provider_originals" ADD CONSTRAINT "provider_originals_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."bases" ADD CONSTRAINT "bases_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."chunks" ADD CONSTRAINT "chunks_base_id_bases_id_fk" FOREIGN KEY ("base_id") REFERENCES "knowledge"."bases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."chunks" ADD CONSTRAINT "chunks_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "knowledge"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge"."documents" ADD CONSTRAINT "documents_base_id_bases_id_fk" FOREIGN KEY ("base_id") REFERENCES "knowledge"."bases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."ai_answers" ADD CONSTRAINT "ai_answers_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."ai_answers" ADD CONSTRAINT "ai_answers_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."ai_answers" ADD CONSTRAINT "ai_answers_check_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."ai_answers" ADD CONSTRAINT "ai_answers_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "seo"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."ai_citations" ADD CONSTRAINT "ai_citations_answer_id_ai_answers_id_fk" FOREIGN KEY ("answer_id") REFERENCES "seo"."ai_answers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."ai_mentions" ADD CONSTRAINT "ai_mentions_answer_id_ai_answers_id_fk" FOREIGN KEY ("answer_id") REFERENCES "seo"."ai_answers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."ai_mentions" ADD CONSTRAINT "ai_mentions_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "seo"."places"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."audit_issues" ADD CONSTRAINT "audit_issues_check_id_site_audits_check_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."site_audits"("check_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."audit_links" ADD CONSTRAINT "audit_links_check_id_site_audits_check_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."site_audits"("check_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."audit_pages" ADD CONSTRAINT "audit_pages_check_id_site_audits_check_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."site_audits"("check_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."checks" ADD CONSTRAINT "checks_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."checks" ADD CONSTRAINT "checks_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."competitor_overrides" ADD CONSTRAINT "competitor_overrides_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."competitor_overrides" ADD CONSTRAINT "competitor_overrides_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."competitor_overrides" ADD CONSTRAINT "competitor_overrides_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "seo"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."key_page_keywords" ADD CONSTRAINT "key_page_keywords_keyword_id_keywords_id_fk" FOREIGN KEY ("keyword_id") REFERENCES "seo"."keywords"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."key_page_keywords" ADD CONSTRAINT "key_page_keywords_key_page_id_key_pages_id_fk" FOREIGN KEY ("key_page_id") REFERENCES "seo"."key_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."key_pages" ADD CONSTRAINT "key_pages_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."key_pages" ADD CONSTRAINT "key_pages_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."keywords" ADD CONSTRAINT "keywords_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."keywords" ADD CONSTRAINT "keywords_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."keywords" ADD CONSTRAINT "keywords_metric_id_keyword_metrics_id_fk" FOREIGN KEY ("metric_id") REFERENCES "seo"."keyword_metrics"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."locations" ADD CONSTRAINT "locations_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."locations" ADD CONSTRAINT "locations_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "seo"."websites"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."locations" ADD CONSTRAINT "locations_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "seo"."places"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."map_points" ADD CONSTRAINT "map_points_scan_id_map_scans_id_fk" FOREIGN KEY ("scan_id") REFERENCES "seo"."map_scans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."map_scans" ADD CONSTRAINT "map_scans_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."map_scans" ADD CONSTRAINT "map_scans_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."map_scans" ADD CONSTRAINT "map_scans_check_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."map_scans" ADD CONSTRAINT "map_scans_keyword_id_keywords_id_fk" FOREIGN KEY ("keyword_id") REFERENCES "seo"."keywords"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."map_standings" ADD CONSTRAINT "map_standings_scan_id_map_scans_id_fk" FOREIGN KEY ("scan_id") REFERENCES "seo"."map_scans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."map_standings" ADD CONSTRAINT "map_standings_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "seo"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."place_snapshots" ADD CONSTRAINT "place_snapshots_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "seo"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."profile_links" ADD CONSTRAINT "profile_links_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."profile_links" ADD CONSTRAINT "profile_links_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."profile_metrics" ADD CONSTRAINT "profile_metrics_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."profile_metrics" ADD CONSTRAINT "profile_metrics_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."profile_search_terms" ADD CONSTRAINT "profile_search_terms_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."profile_search_terms" ADD CONSTRAINT "profile_search_terms_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."provider_tasks" ADD CONSTRAINT "provider_tasks_check_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."questions" ADD CONSTRAINT "questions_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."questions" ADD CONSTRAINT "questions_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."review_drafts" ADD CONSTRAINT "review_drafts_location_id_profile_links_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."profile_links"("location_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."review_drafts" ADD CONSTRAINT "review_drafts_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."reviews" ADD CONSTRAINT "reviews_location_id_profile_links_location_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."profile_links"("location_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."reviews" ADD CONSTRAINT "reviews_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."serp_items" ADD CONSTRAINT "serp_items_result_id_serp_results_id_fk" FOREIGN KEY ("result_id") REFERENCES "seo"."serp_results"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."serp_items" ADD CONSTRAINT "serp_items_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "seo"."places"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."serp_results" ADD CONSTRAINT "serp_results_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."serp_results" ADD CONSTRAINT "serp_results_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."serp_results" ADD CONSTRAINT "serp_results_check_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."serp_results" ADD CONSTRAINT "serp_results_keyword_id_keywords_id_fk" FOREIGN KEY ("keyword_id") REFERENCES "seo"."keywords"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_audits" ADD CONSTRAINT "site_audits_check_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_audits" ADD CONSTRAINT "site_audits_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_audits" ADD CONSTRAINT "site_audits_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_search_pages" ADD CONSTRAINT "site_search_pages_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "seo"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_search_pages" ADD CONSTRAINT "site_search_pages_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_search_queries" ADD CONSTRAINT "site_search_queries_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "seo"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."site_search_queries" ADD CONSTRAINT "site_search_queries_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."todos" ADD CONSTRAINT "todos_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."todos" ADD CONSTRAINT "todos_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "seo"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."todos" ADD CONSTRAINT "todos_check_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "seo"."checks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seo"."websites" ADD CONSTRAINT "websites_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."activity" ADD CONSTRAINT "activity_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "auth"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistants_org" ON "ai"."assistants" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assistants_one_builtin" ON "ai"."assistants" USING btree ("organization_id") WHERE builtin;--> statement-breakpoint
CREATE INDEX "conversations_member" ON "ai"."conversations" USING btree ("organization_id","user_id","updated_at");--> statement-breakpoint
CREATE INDEX "messages_conversation" ON "ai"."messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "runs_org_time" ON "automation"."runs" USING btree ("organization_id","queued_at");--> statement-breakpoint
CREATE UNIQUE INDEX "schedules_unique" ON "automation"."schedules" USING btree ("organization_id","job_id","target_id");--> statement-breakpoint
CREATE INDEX "schedules_due" ON "automation"."schedules" USING btree ("next_run_at") WHERE paused = false;--> statement-breakpoint
CREATE INDEX "tasks_org_status" ON "automation"."tasks" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_open_source" ON "automation"."tasks" USING btree ("organization_id","kind","source_id") WHERE status = 'open' and source_id is not null;--> statement-breakpoint
CREATE INDEX "plan_prices_plan" ON "billing"."plan_prices" USING btree ("plan_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plans_one_default" ON "billing"."plans" USING btree ("is_default") WHERE "billing"."plans"."is_default";--> statement-breakpoint
CREATE INDEX "subscriptions_org" ON "billing"."subscriptions" USING btree ("organization_id","status");--> statement-breakpoint
CREATE INDEX "usage_org_meter" ON "billing"."usage_events" USING btree ("organization_id","meter","occurred_at");--> statement-breakpoint
CREATE INDEX "connections_org_target" ON "integrations"."connections" USING btree ("organization_id","target_type","target_id") WHERE revoked_at is null;--> statement-breakpoint
CREATE UNIQUE INDEX "connections_external" ON "integrations"."connections" USING btree ("provider_id","external_id","target_id") WHERE revoked_at is null;--> statement-breakpoint
CREATE INDEX "provider_originals_ref" ON "integrations"."provider_originals" USING btree ("provider_id","ref");--> statement-breakpoint
CREATE INDEX "provider_originals_created" ON "integrations"."provider_originals" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_events_external" ON "integrations"."webhook_events" USING btree ("provider_id","external_id");--> statement-breakpoint
CREATE INDEX "bases_org" ON "knowledge"."bases" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "chunks_document" ON "knowledge"."chunks" USING btree ("document_id","ordinal");--> statement-breakpoint
CREATE INDEX "chunks_base" ON "knowledge"."chunks" USING btree ("base_id");--> statement-breakpoint
CREATE INDEX "chunks_tsv" ON "knowledge"."chunks" USING gin ("tsv");--> statement-breakpoint
CREATE INDEX "documents_base" ON "knowledge"."documents" USING btree ("base_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_answers_location" ON "seo"."ai_answers" USING btree ("location_id","checked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_answers_check" ON "seo"."ai_answers" USING btree ("check_id","question_id","engine");--> statement-breakpoint
CREATE INDEX "ai_citations_domain" ON "seo"."ai_citations" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "checks_location" ON "seo"."checks" USING btree ("location_id","kind","queued_at");--> statement-breakpoint
CREATE INDEX "checks_run" ON "seo"."checks" USING btree ("run_id");--> statement-breakpoint
CREATE UNIQUE INDEX "competitor_overrides_place" ON "seo"."competitor_overrides" USING btree ("location_id","place_id");--> statement-breakpoint
CREATE UNIQUE INDEX "key_pages_path" ON "seo"."key_pages" USING btree ("location_id","path");--> statement-breakpoint
CREATE UNIQUE INDEX "keyword_metrics_key" ON "seo"."keyword_metrics" USING btree ("term","country_code","language_code");--> statement-breakpoint
CREATE UNIQUE INDEX "keywords_term" ON "seo"."keywords" USING btree ("location_id","term");--> statement-breakpoint
CREATE INDEX "locations_org" ON "seo"."locations" USING btree ("organization_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "locations_place" ON "seo"."locations" USING btree ("organization_id","place_id") WHERE status <> 'archived' and place_id is not null;--> statement-breakpoint
CREATE INDEX "map_scans_location" ON "seo"."map_scans" USING btree ("location_id","checked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "map_scans_check_keyword" ON "seo"."map_scans" USING btree ("check_id","keyword_id");--> statement-breakpoint
CREATE INDEX "map_standings_place" ON "seo"."map_standings" USING btree ("place_id");--> statement-breakpoint
CREATE UNIQUE INDEX "place_cities_label" ON "seo"."place_cities" USING btree ("country_code","label");--> statement-breakpoint
CREATE UNIQUE INDEX "places_google" ON "seo"."places" USING btree ("google_place_id");--> statement-breakpoint
CREATE INDEX "places_domain" ON "seo"."places" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "profile_links_connection" ON "seo"."profile_links" USING btree ("connection_id");--> statement-breakpoint
CREATE INDEX "profile_links_name" ON "seo"."profile_links" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "provider_tasks_external" ON "seo"."provider_tasks" USING btree ("external_task_id");--> statement-breakpoint
CREATE INDEX "provider_tasks_waiting" ON "seo"."provider_tasks" USING btree ("posted_at") WHERE status = 'posted';--> statement-breakpoint
CREATE INDEX "provider_tasks_check" ON "seo"."provider_tasks" USING btree ("check_id");--> statement-breakpoint
CREATE UNIQUE INDEX "questions_text" ON "seo"."questions" USING btree ("location_id","text");--> statement-breakpoint
CREATE INDEX "reviews_location_created" ON "seo"."reviews" USING btree ("location_id","created_at");--> statement-breakpoint
CREATE INDEX "reviews_location_stars" ON "seo"."reviews" USING btree ("location_id","stars");--> statement-breakpoint
CREATE INDEX "serp_items_domain" ON "seo"."serp_items" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "serp_results_location" ON "seo"."serp_results" USING btree ("location_id","checked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "serp_results_check_keyword" ON "seo"."serp_results" USING btree ("check_id","keyword_id");--> statement-breakpoint
CREATE INDEX "site_audits_location" ON "seo"."site_audits" USING btree ("location_id","checked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "todos_fingerprint" ON "seo"."todos" USING btree ("location_id","fingerprint");--> statement-breakpoint
CREATE INDEX "todos_open" ON "seo"."todos" USING btree ("location_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "websites_domain" ON "seo"."websites" USING btree ("organization_id","domain");--> statement-breakpoint
CREATE INDEX "activity_org_time" ON "core"."activity" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "outbox_pending" ON "core"."outbox" USING btree ("available_at") WHERE processed_at is null;--> statement-breakpoint
-- Nearest-neighbour indexes for the common embedding sizes. The column is untyped `vector` (one table for every
-- model), so each index casts to its size and applies when a query casts the same way and filters on dimensions:
-- (embedding::vector(1536)) <=> $1 ... where dimensions = 1536. Other sizes are searched exactly.
CREATE INDEX "chunks_hnsw_1536" ON "knowledge"."chunks" USING hnsw (("embedding"::vector(1536)) vector_cosine_ops) WHERE "dimensions" = 1536;--> statement-breakpoint
CREATE INDEX "chunks_hnsw_768" ON "knowledge"."chunks" USING hnsw (("embedding"::vector(768)) vector_cosine_ops) WHERE "dimensions" = 768;
