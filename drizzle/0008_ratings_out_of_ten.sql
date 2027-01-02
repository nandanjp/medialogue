ALTER TABLE "reviews" DROP CONSTRAINT "reviews_rating";--> statement-breakpoint
-- Kept as half stars out of five until here: the same rating out of ten is twice as many halves.
UPDATE "reviews" SET "rating" = "rating" * 2 WHERE "rating" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating" CHECK ("reviews"."rating" between 1 and 20);