import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { runMigrations } from "../src/db/migrations.ts";

const DATABASE_URL = process.env.DATABASE_URL;
const needsDb = DATABASE_URL === undefined ? { skip: "DATABASE_URL not set" } : {};

/** A database of the test's own, made for it and dropped after, so every migration is applied from nothing. */
async function withDatabase(work: (connect: () => ReturnType<typeof postgres>) => Promise<void>): Promise<void> {
  const admin = postgres(DATABASE_URL!, { max: 1, onnotice: () => {} });
  const name = `migrate_test_${crypto.randomUUID().replaceAll("-", "")}`;
  await admin.unsafe(`create database ${name}`);
  const url = new URL(DATABASE_URL!);
  url.pathname = `/${name}`;
  const open: ReturnType<typeof postgres>[] = [];
  try {
    await work(() => {
      const sql = postgres(url.toString(), { max: 1, onnotice: () => {} });
      open.push(sql);
      return sql;
    });
  } finally {
    await Promise.all(open.map((sql) => sql.end({ timeout: 5 })));
    await admin.unsafe(`drop database ${name}`);
    await admin.end({ timeout: 5 });
  }
}

/** Pods of a rollout, or several replicas, can start together (ADR-0007). */
test("concurrent migrators apply every migration exactly once", needsDb, () =>
  withDatabase(async (connect) => {
    const migrators = Array.from({ length: 3 }, connect);
    await Promise.all(migrators.map((sql) => runMigrations(sql, "./drizzle")));

    const check = migrators[0]!;
    const applied = await check`select count(*)::int as n from drizzle.__drizzle_migrations`;
    const journal = (await import("../drizzle/meta/_journal.json", { with: { type: "json" } })).default;
    assert.equal(applied[0]!.n, journal.entries.length);

    const [users] = await check`select to_regclass('public.users') is not null as present`;
    assert.equal(users!.present, true);
  }));

/** ADR-0021: what was given out of five has to come through as the same rating out of ten. */
test("ratings out of five become the same out of ten", needsDb, () =>
  withDatabase(async (connect) => {
    const before = await mkdtemp(join(tmpdir(), "medialogue-drizzle-"));
    try {
      await cp("./drizzle", before, { recursive: true });
      const path = join(before, "meta/_journal.json");
      const journal = JSON.parse(await readFile(path, "utf8")) as { entries: { tag: string }[] };
      const at = journal.entries.findIndex((e) => e.tag === "0008_ratings_out_of_ten");
      await writeFile(path, JSON.stringify({ ...journal, entries: journal.entries.slice(0, at) }));

      const sql = connect();
      await runMigrations(sql, before);
      const [user] = await sql`insert into users (google_sub, email, display_name) values ('s', 's@example.test', 'S') returning id`;
      const [title] = await sql`
        insert into titles (source, kind, external_id, name, original_name, overview, airing, genres, origin_countries, original_language, animation, fetched_at)
        values ('tmdb', 'tv', 1, 'T', 'T', '', false, '{}', '{}', 'ko', false, now()) returning id`;
      // 4.5 stars, the least and the most, and a review with no rating.
      for (const [season, rating] of [[1, 9], [2, 1], [3, 10], [4, null]] as const)
        await sql`insert into reviews (user_id, title_id, season, rating) values (${user!.id}, ${title!.id}, ${season}, ${rating})`;

      await runMigrations(sql, "./drizzle");
      const kept = await sql`select rating from reviews order by season`;
      assert.deepEqual(kept.map((r) => r.rating), [18, 2, 20, null]);
    } finally {
      await rm(before, { recursive: true });
    }
  }));
