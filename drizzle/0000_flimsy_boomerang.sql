CREATE TYPE "public"."fact_source_type" AS ENUM('chat', 'document');--> statement-breakpoint
CREATE TYPE "public"."fact_status" AS ENUM('pending', 'active', 'superseded', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."fact_visibility" AS ENUM('private', 'public');--> statement-breakpoint
CREATE TABLE "facts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"text" text NOT NULL,
	"source_type" "fact_source_type" NOT NULL,
	"source_ref" text,
	"visibility" "fact_visibility" DEFAULT 'private' NOT NULL,
	"importance" integer NOT NULL,
	"confidence" real NOT NULL,
	"reason" text,
	"status" "fact_status" DEFAULT 'pending' NOT NULL,
	"superseded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"use_count" integer DEFAULT 0 NOT NULL,
	"search" "tsvector" GENERATED ALWAYS AS (to_tsvector('english', "text")) STORED NOT NULL,
	CONSTRAINT "facts_importance_check" CHECK ("facts"."importance" between 1 and 5),
	CONSTRAINT "facts_confidence_check" CHECK ("facts"."confidence" >= 0 and "facts"."confidence" <= 1),
	CONSTRAINT "facts_use_count_check" CHECK ("facts"."use_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "facts" ADD CONSTRAINT "facts_superseded_by_facts_id_fk" FOREIGN KEY ("superseded_by") REFERENCES "public"."facts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "facts_status_created_at_idx" ON "facts" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "facts_visibility_created_at_idx" ON "facts" USING btree ("visibility","created_at");--> statement-breakpoint
CREATE INDEX "facts_created_at_idx" ON "facts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "facts_search_idx" ON "facts" USING gin ("search");