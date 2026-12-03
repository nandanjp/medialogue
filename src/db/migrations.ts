import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/**
 * Any fixed bigint; every migrator in every pod agrees on it. Session-level,
 * so it needs a direct connection: a transaction-mode pooler would hand the
 * unlock to a different backend (ADR-0007).
 */
const MIGRATION_LOCK = 7_310_001;

/**
 * Applies pending migrations while holding an advisory lock, so pods starting
 * together queue here and the later ones find nothing left to do.
 */
export async function runMigrations(sql: ReturnType<typeof postgres>, folder: string): Promise<void> {
  await sql`select pg_advisory_lock(${MIGRATION_LOCK})`;
  try {
    await migrate(drizzle(sql), { migrationsFolder: folder });
  } finally {
    await sql`select pg_advisory_unlock(${MIGRATION_LOCK})`;
  }
}
