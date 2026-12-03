import { test } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { runMigrations } from "../src/db/migrations.ts";

const DATABASE_URL = process.env.DATABASE_URL;
const needsDb = DATABASE_URL === undefined ? { skip: "DATABASE_URL not set" } : {};

/**
 * Pods of a rollout, or several replicas, can start together (ADR-0007). Run
 * against a database of its own, created and dropped here, so every migration
 * is applied from nothing.
 */
test("concurrent migrators apply every migration exactly once", needsDb, async () => {
  const admin = postgres(DATABASE_URL!, { max: 1, onnotice: () => {} });
  const name = `migrate_test_${crypto.randomUUID().replaceAll("-", "")}`;
  await admin.unsafe(`create database ${name}`);

  const url = new URL(DATABASE_URL!);
  url.pathname = `/${name}`;
  const migrators = Array.from({ length: 3 }, () => postgres(url.toString(), { max: 1, onnotice: () => {} }));

  try {
    await Promise.all(migrators.map((sql) => runMigrations(sql, "./drizzle")));

    const check = migrators[0]!;
    const applied = await check`select count(*)::int as n from drizzle.__drizzle_migrations`;
    const journal = (await import("../drizzle/meta/_journal.json", { with: { type: "json" } })).default;
    assert.equal(applied[0]!.n, journal.entries.length);

    const [users] = await check`select to_regclass('public.users') is not null as present`;
    assert.equal(users!.present, true);
  } finally {
    await Promise.all(migrators.map((sql) => sql.end({ timeout: 5 })));
    await admin.unsafe(`drop database ${name}`);
    await admin.end({ timeout: 5 });
  }
});
