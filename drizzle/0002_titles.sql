CREATE TABLE "seasons" (
	"title_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"name" text NOT NULL,
	"episode_count" integer NOT NULL,
	"air_date" date,
	"poster_path" text,
	CONSTRAINT "seasons_title_id_number_pk" PRIMARY KEY("title_id","number")
);
--> statement-breakpoint
CREATE TABLE "titles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text DEFAULT 'tmdb' NOT NULL,
	"kind" text NOT NULL,
	"external_id" integer NOT NULL,
	"name" text NOT NULL,
	"original_name" text NOT NULL,
	"overview" text NOT NULL,
	"poster_path" text,
	"backdrop_path" text,
	"released_on" date,
	"status" text,
	"airing" boolean NOT NULL,
	"genres" text[] NOT NULL,
	"origin_countries" text[] NOT NULL,
	"original_language" text NOT NULL,
	"animation" boolean NOT NULL,
	"runtime_minutes" integer,
	"season_count" integer,
	"episode_count" integer,
	"fetched_at" timestamp with time zone NOT NULL,
	CONSTRAINT "titles_source_kind_external_id" UNIQUE("source","kind","external_id")
);
--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;