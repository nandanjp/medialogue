import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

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
