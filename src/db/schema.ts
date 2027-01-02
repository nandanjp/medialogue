import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { Block } from "../reviews/model.ts";

/**
 * A person, identified by Google's `sub` (ADR-0005). Email and names are
 * copies refreshed at each sign-in, never keys: an email can change hands.
 */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  googleSub: text("google_sub").notNull().unique(),
  email: text("email").notNull(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  /** Chosen by the person before publishing; lowercase, unique. Their public address, /@handle. */
  handle: text("handle").unique(),
  /** The name on their public reviews. Never Google's name unless they typed it. */
  publicName: text("public_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One signed-in browser. Only the SHA-256 of the cookie's token is kept, so a
 * copy of this table cannot be replayed as sessions. Deleting a row signs that
 * browser out.
 */
export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

/**
 * Fixed-window counters, in Postgres so every replica shares them (ADR-0004).
 * One row per bucket, reused when its window lapses.
 */
export const rateLimits = pgTable("rate_limits", {
  bucket: text("bucket").primaryKey(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
  hits: integer("hits").notNull(),
});

/**
 * TMDB's metadata for every title someone has opened: a cache, not a mirror
 * (ADR-0006). Library entries and reviews will reference `id`, never TMDB's.
 */
export const titles = pgTable(
  "titles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("source").notNull().default("tmdb"),
    kind: text("kind", { enum: ["tv", "movie"] }).notNull(),
    externalId: integer("external_id").notNull(),
    name: text("name").notNull(),
    originalName: text("original_name").notNull(),
    overview: text("overview").notNull(),
    posterPath: text("poster_path"),
    backdropPath: text("backdrop_path"),
    releasedOn: date("released_on"),
    status: text("status"),
    airing: boolean("airing").notNull(),
    genres: text("genres").array().notNull(),
    originCountries: text("origin_countries").array().notNull(),
    originalLanguage: text("original_language").notNull(),
    animation: boolean("animation").notNull(),
    runtimeMinutes: integer("runtime_minutes"),
    seasonCount: integer("season_count"),
    episodeCount: integer("episode_count"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  },
  (t) => [unique("titles_source_kind_external_id").on(t.source, t.kind, t.externalId)],
);

/** A show's seasons as TMDB lists them, specials as season 0. */
export const seasons = pgTable(
  "seasons",
  {
    titleId: uuid("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    name: text("name").notNull(),
    episodeCount: integer("episode_count").notNull(),
    airDate: date("air_date"),
    posterPath: text("poster_path"),
  },
  (t) => [primaryKey({ columns: [t.titleId, t.number] })],
);

/**
 * One title in one person's library. Every query on this table is scoped by
 * `user_id` from the session (CLAUDE.md).
 */
export const libraryEntries = pgTable(
  "library_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    titleId: uuid("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "restrict" }),
    status: text("status", { enum: ["watching", "planned", "completed", "on_hold", "dropped"] }).notNull(),
    /** Watched up to and including (season, episode); both null for nothing yet, and for films. */
    progressSeason: integer("progress_season"),
    progressEpisode: integer("progress_episode"),
    /** Instants, not dates: shown in the reader's own timezone. */
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("library_entries_user_title").on(t.userId, t.titleId),
    index("library_entries_user_status_idx").on(t.userId, t.status, t.updatedAt),
    check("library_entries_status", sql`${t.status} in ('watching', 'planned', 'completed', 'on_hold', 'dropped')`),
    check("library_entries_progress_pair", sql`(${t.progressSeason} is null) = (${t.progressEpisode} is null)`),
  ],
);

/**
 * One person's review of a title, or of one season of a show (ADR-0008). The
 * body is a block document saved whole; `revision` refuses a save made on a
 * version that has since moved on. Scoped by `user_id` like everything personal.
 */
export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    titleId: uuid("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "restrict" }),
    /** Null for the title as a whole. */
    season: integer("season"),
    /** Half points out of ten as whole numbers, 1–20, so 8.5 is 17. Null when unrated. */
    rating: smallint("rating"),
    verdict: text("verdict").notNull().default(""),
    body: jsonb("body").$type<Block[]>().notNull().default([]),
    /** The picture across the top: an upload, or a still of the title from TMDB. At most one. */
    headerImageId: uuid("header_image_id"),
    headerBackdrop: text("header_backdrop"),
    revision: integer("revision").notNull().default(0),
    /** Private until its author publishes it (ADR-0008). */
    visibility: text("visibility", { enum: ["private", "public"] }).notNull().default("private"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // NULLS NOT DISTINCT: without it every whole-title review (season null) would count as different.
    unique("reviews_user_title_season").on(t.userId, t.titleId, t.season).nullsNotDistinct(),
    index("reviews_user_updated_idx").on(t.userId, t.updatedAt),
    check("reviews_rating", sql`${t.rating} between 1 and 20`),
    check("reviews_season", sql`${t.season} > 0`),
    check("reviews_one_header", sql`${t.headerImageId} is null or ${t.headerBackdrop} is null`),
    check("reviews_visibility", sql`${t.visibility} in ('private', 'public')`),
    index("reviews_public_idx").on(t.userId, t.visibility, t.publishedAt),
  ],
);

/**
 * An uploaded picture: two JPEGs the browser made, on the volume under the
 * owner's directory (ADR-0010). `reviewId` is the review that uses it;
 * `unusedSince` is when it last stopped being used by any. An image no review
 * uses, for a day, is swept.
 */
export const images = pgTable(
  "images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reviewId: uuid("review_id").references(() => reviews.id, { onDelete: "set null" }),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    /** Display plus thumbnail, counted against the owner's quota. */
    bytes: integer("bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    unusedSince: timestamp("unused_since", { withTimezone: true }).defaultNow(),
  },
  // No check tying the two together: the review's foreign key clears `reviewId`
  // on its own, and the sweep falls back to `createdAt` when it has to.
  (t) => [index("images_user_idx").on(t.userId, t.reviewId)],
);

/**
 * Discovery rows as TMDB last gave them (step 10): the same for everyone, so
 * cached once in Postgres where every replica sees it, not per pod or per person.
 */
export const discoverRows = pgTable("discover_rows", {
  /** The row and, for rows that depend on the date, the day it was fetched for. */
  key: text("key").primaryKey(),
  items: jsonb("items").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
});
