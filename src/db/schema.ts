import { boolean, date, index, integer, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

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
