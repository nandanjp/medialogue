ALTER TABLE "reviews" ADD COLUMN "visibility" text DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "handle" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "public_name" text;--> statement-breakpoint
CREATE INDEX "reviews_public_idx" ON "reviews" USING btree ("user_id","visibility","published_at");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_handle_unique" UNIQUE("handle");--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_visibility" CHECK ("reviews"."visibility" in ('private', 'public'));