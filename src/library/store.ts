import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import { libraryEntries, reviews, seasons, titles } from "../db/schema.ts";
import type { CatalogKind, TitleDetail } from "../catalog/shared.ts";
import { resolveTitle } from "../catalog/store.ts";
import {
  isValidProgress,
  lastEpisode,
  nextEpisode,
  totalEpisodes,
  watchedEpisodes,
  type LibraryEntry,
  type Progress,
  type Status,
} from "./shared.ts";

/** A request the rules refuse; the message is shown to the person. */
export class LibraryRuleError extends Error {}

const DAY_MS = 24 * 60 * 60 * 1000;

type Row = typeof libraryEntries.$inferSelect;
type Fields = Pick<Row, "status" | "progressSeason" | "progressEpisode" | "startedAt" | "finishedAt">;

const progressOf = (r: Pick<Row, "progressSeason" | "progressEpisode">): Progress | null =>
  r.progressSeason === null || r.progressEpisode === null ? null : { season: r.progressSeason, episode: r.progressEpisode };

const same = (a: Progress | null, b: Progress | null) => a !== null && b !== null && a.season === b.season && a.episode === b.episode;

/**
 * Where an entry ends up when its status or progress is set. Dates follow the
 * status: starting stamps `startedAt` once, completing stamps `finishedAt`,
 * going back to "plan to watch" forgets both, and watching a completed show
 * again starts it over. A show whose progress reaches its last episode while
 * not airing completes itself. A completed title's finish can also be given, for
 * one watched before it was added here.
 */
export function transition(current: Fields | null, status: Status, progress: Progress | null | undefined, title: TitleDetail, now: Date, finishedAt?: Date): Fields {
  if (title.kind === "movie" && progress !== undefined && progress !== null) throw new LibraryRuleError("A film has no episodes to track.");
  if (progress !== undefined && progress !== null && !isValidProgress(title.seasons, progress)) {
    throw new LibraryRuleError("That episode isn't in this show.");
  }
  if (finishedAt !== undefined && status !== "completed") throw new LibraryRuleError("Only a completed title has a finish date.");
  // A day's grace, because "today" picked in the morning means noon, which is still to come.
  if (finishedAt !== undefined && finishedAt.getTime() > now.getTime() + DAY_MS) throw new LibraryRuleError("That finish date is in the future.");

  // Watching a completed show again is a rewatch, from the beginning.
  const rewatch = current?.status === "completed" && status === "watching";
  const kept = progress !== undefined ? progress : current === null || rewatch ? null : progressOf(current);
  const last = title.kind === "tv" ? lastEpisode(title.seasons) : null;
  // Only when this change moved progress onto the last episode, never on a bare status change.
  const finished = status === "watching" && progress !== undefined && title.kind === "tv" && !title.airing && same(kept, last);
  const effective: Status = finished ? "completed" : status;

  const pair = (p: Progress | null) => ({ progressSeason: p?.season ?? null, progressEpisode: p?.episode ?? null });

  switch (effective) {
    case "planned":
      return { status: effective, ...pair(null), startedAt: null, finishedAt: null };
    case "completed": {
      const already = current?.status === "completed";
      const started = already ? current.startedAt : (current?.startedAt ?? now);
      const ended = finishedAt !== undefined ? (finishedAt < now ? finishedAt : now) : already ? current.finishedAt : now;
      // A start after the finish was only the day it was added here, so it is dropped rather than shown.
      return { status: effective, ...pair(last), startedAt: started !== null && ended !== null && started > ended ? null : started, finishedAt: ended };
    }
    default:
      return { status: effective, ...pair(kept), startedAt: current?.startedAt ?? now, finishedAt: null };
  }
}

async function toEntries(userId: string, rows: { entry: Row; title: typeof titles.$inferSelect }[]): Promise<LibraryEntry[]> {
  const ids = rows.filter((r) => r.title.kind === "tv").map((r) => r.title.id);
  const counts = ids.length === 0 ? [] : await getDb().select({ titleId: seasons.titleId, number: seasons.number, episodeCount: seasons.episodeCount }).from(seasons).where(inArray(seasons.titleId, ids));
  // This person's reviews of the whole title, never a season's or anyone else's.
  const all = rows.map((r) => r.title.id);
  const reviewed =
    all.length === 0
      ? []
      : await getDb()
          .select({ titleId: reviews.titleId, rating: reviews.rating })
          .from(reviews)
          .where(and(eq(reviews.userId, userId), inArray(reviews.titleId, all), isNull(reviews.season)));

  return rows.map(({ entry, title }) => {
    const own = counts.filter((s) => s.titleId === title.id);
    const progress = progressOf(entry);
    const review = reviewed.find((r) => r.titleId === title.id);
    return {
      status: entry.status,
      progress,
      watchedEpisodes: watchedEpisodes(own, progress),
      totalEpisodes: totalEpisodes(own),
      next: title.kind === "tv" ? nextEpisode(own, progress) : null,
      startedAt: entry.startedAt?.toISOString() ?? null,
      finishedAt: entry.finishedAt?.toISOString() ?? null,
      updatedAt: entry.updatedAt.toISOString(),
      title: {
        kind: title.kind,
        externalId: title.externalId,
        name: title.name,
        posterPath: title.posterPath,
        releasedOn: title.releasedOn,
        airing: title.airing,
        originCountries: title.originCountries,
        originalLanguage: title.originalLanguage,
        animation: title.animation,
        genres: title.genres,
        runtimeMinutes: title.runtimeMinutes,
      },
      review: review === undefined ? null : { rating: review.rating === null ? null : review.rating / 2 },
    };
  });
}

/** Most recently touched first, so what is being watched now leads. */
export async function listEntries(userId: string, status?: Status): Promise<LibraryEntry[]> {
  const rows = await getDb()
    .select({ entry: libraryEntries, title: titles })
    .from(libraryEntries)
    .innerJoin(titles, eq(titles.id, libraryEntries.titleId))
    .where(status === undefined ? eq(libraryEntries.userId, userId) : and(eq(libraryEntries.userId, userId), eq(libraryEntries.status, status)))
    .orderBy(desc(libraryEntries.updatedAt));
  return toEntries(userId, rows);
}

/** Without fetching from TMDB: a title nobody has opened is in nobody's library. */
export async function findEntry(userId: string, kind: CatalogKind, externalId: number): Promise<LibraryEntry | null> {
  const rows = await getDb()
    .select({ entry: libraryEntries, title: titles })
    .from(libraryEntries)
    .innerJoin(titles, eq(titles.id, libraryEntries.titleId))
    .where(and(eq(libraryEntries.userId, userId), eq(titles.source, "tmdb"), eq(titles.kind, kind), eq(titles.externalId, externalId)));
  return (await toEntries(userId, rows))[0] ?? null;
}

/**
 * Reads the entry under a row lock and writes what `decide` returns, so two
 * quick presses of "watched next" are applied one after the other, not both
 * on the same starting point.
 */
async function change(userId: string, kind: CatalogKind, externalId: number, decide: (current: Row | null, title: TitleDetail, now: Date) => Fields): Promise<LibraryEntry> {
  const { id: titleId, detail } = await resolveTitle(kind, externalId);
  await getDb().transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(libraryEntries)
      .where(and(eq(libraryEntries.userId, userId), eq(libraryEntries.titleId, titleId)))
      .for("update");
    const fields = { ...decide(current ?? null, detail, new Date()), updatedAt: new Date() };
    if (current === undefined) {
      // A concurrent first add for the same title loses the race to the unique
      // constraint and becomes an update rather than an error.
      await tx
        .insert(libraryEntries)
        .values({ userId, titleId, ...fields })
        .onConflictDoUpdate({ target: [libraryEntries.userId, libraryEntries.titleId], set: fields });
    } else {
      await tx.update(libraryEntries).set(fields).where(eq(libraryEntries.id, current.id));
    }
  });
  return (await findEntry(userId, kind, externalId))!;
}

export const setEntry = (userId: string, kind: CatalogKind, externalId: number, status: Status, progress: Progress | null | undefined, finishedAt?: Date) =>
  change(userId, kind, externalId, (current, title, now) => transition(current, status, progress, title, now, finishedAt));

/** One more episode watched. Starts a show that was planned, on hold or not yet added. */
export const watchedNext = (userId: string, kind: CatalogKind, externalId: number) =>
  change(userId, kind, externalId, (current, title, now) => {
    if (title.kind === "movie") throw new LibraryRuleError("A film has no episodes to track.");
    const next = nextEpisode(title.seasons, current === null ? null : progressOf(current));
    if (next === null) throw new LibraryRuleError(title.airing ? "You're caught up — the next episode hasn't aired." : "That was the last episode.");
    return transition(current, "watching", next, title, now);
  });

export async function removeEntry(userId: string, kind: CatalogKind, externalId: number): Promise<boolean> {
  const [title] = await getDb()
    .select({ id: titles.id })
    .from(titles)
    .where(and(eq(titles.source, "tmdb"), eq(titles.kind, kind), eq(titles.externalId, externalId)));
  if (title === undefined) return false;
  const deleted = await getDb()
    .delete(libraryEntries)
    .where(and(eq(libraryEntries.userId, userId), eq(libraryEntries.titleId, title.id)))
    .returning({ id: libraryEntries.id });
  return deleted.length > 0;
}
