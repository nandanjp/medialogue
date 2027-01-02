/**
 * The library's vocabulary and progress rules. Shared with the SPA, so it
 * imports nothing but types.
 */
import type { CatalogKind, Season } from "../catalog/shared.ts";

export const STATUSES = ["watching", "planned", "completed", "on_hold", "dropped"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  watching: "Watching",
  planned: "Plan to watch",
  completed: "Completed",
  on_hold: "On hold",
  dropped: "Dropped",
};

/** Watched up to and including this episode. */
export type Progress = { season: number; episode: number };

export type TitleSummary = {
  kind: CatalogKind;
  externalId: number;
  name: string;
  posterPath: string | null;
  releasedOn: string | null;
  airing: boolean;
  originCountries: string[];
  originalLanguage: string;
  animation: boolean;
};

export type LibraryEntry = {
  status: Status;
  progress: Progress | null;
  watchedEpisodes: number;
  totalEpisodes: number;
  /** The episode "watched next" records, across a season's end; null when there is none (a film, or the last episode watched). */
  next: Progress | null;
  startedAt: string | null;
  finishedAt: string | null;
  updatedAt: string;
  /** Genres and length too, so the library can be read without opening each title. */
  title: TitleSummary & { genres: string[]; runtimeMinutes: number | null };
  /** Your review of the title as a whole, if written; its rating out of ten, in halves, or null unrated. */
  review: { rating: number | null } | null;
};

type SeasonCounts = Pick<Season, "number" | "episodeCount">[];

/** Specials (season 0) are extras: never part of progress. */
const regular = (seasons: SeasonCounts) =>
  seasons.filter((s) => s.number > 0 && s.episodeCount > 0).sort((a, b) => a.number - b.number);

export const totalEpisodes = (seasons: SeasonCounts): number => regular(seasons).reduce((n, s) => n + s.episodeCount, 0);

export function watchedEpisodes(seasons: SeasonCounts, progress: Progress | null): number {
  if (progress === null) return 0;
  return regular(seasons).reduce((n, s) => n + (s.number < progress.season ? s.episodeCount : s.number === progress.season ? progress.episode : 0), 0);
}

/** A position the catalogue knows: a regular season, an episode within it. */
export function isValidProgress(seasons: SeasonCounts, p: Progress): boolean {
  const season = regular(seasons).find((s) => s.number === p.season);
  return season !== undefined && p.episode >= 1 && p.episode <= season.episodeCount;
}

/** The episode after `progress`, crossing into the next season; null when there is none yet. */
export function nextEpisode(seasons: SeasonCounts, progress: Progress | null): Progress | null {
  const list = regular(seasons);
  if (progress === null) return list[0] === undefined ? null : { season: list[0].number, episode: 1 };
  const here = list.find((s) => s.number === progress.season);
  if (here !== undefined && progress.episode < here.episodeCount) return { season: progress.season, episode: progress.episode + 1 };
  const after = list.find((s) => s.number > progress.season);
  return after === undefined ? null : { season: after.number, episode: 1 };
}

export function lastEpisode(seasons: SeasonCounts): Progress | null {
  const list = regular(seasons);
  const last = list[list.length - 1];
  return last === undefined ? null : { season: last.number, episode: last.episodeCount };
}

/**
 * The instant kept for a finish day (`YYYY-MM-DD`) picked in the reader's own
 * timezone. Noon UTC, which reads as that day from Honolulu to Seoul, so it holds
 * when the reader travels; local noon in the few zones too far east for that; or
 * the start, when that was later the same day.
 */
export function finishOn(day: string, startedAt: string | null): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const here = new Date(y, m - 1, d, 12);
  const sameDay = (at: Date) => at.toDateString() === here.toDateString();
  const utc = new Date(Date.UTC(y, m - 1, d, 12));
  const noon = sameDay(utc) ? utc : here;
  const start = startedAt === null ? null : new Date(startedAt);
  return (start !== null && start > noon && sameDay(start) ? start : noon).toISOString();
}

export const formatProgress = (p: Progress): string => `S${p.season} · E${p.episode}`;
