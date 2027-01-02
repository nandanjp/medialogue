import type { TagColor } from "@kujoforall/paper-ui";
import type { LibraryEntry } from "../../../src/library/shared.ts";
import { MAX_RATING } from "../../../src/reviews/shared.ts";
import type { Property } from "@kujoforall/paper-ui/lib/database";
import { toISODate } from "@kujoforall/paper-ui/lib/dates";

/* What a library entry says at a glance, in words and colour, for the table's
   cells and the peek alike. */

/** TMDB's genres, film and TV, by family. Drama, which nearly every title has, is the quietest, so the rest stand out. */
const GENRE_COLOURS: Record<string, TagColor> = {
  Drama: "gray",
  Romance: "pink",
  Soap: "pink",
  Comedy: "yellow",
  Family: "green",
  Kids: "green",
  Crime: "red",
  Thriller: "red",
  Horror: "red",
  Mystery: "purple",
  Action: "orange",
  Adventure: "orange",
  "Action & Adventure": "orange",
  "Sci-Fi & Fantasy": "blue",
  "Science Fiction": "blue",
  Fantasy: "blue",
  Animation: "purple",
  History: "brown",
  War: "brown",
  "War & Politics": "brown",
  Western: "brown",
};

export const genreColor = (genre: string): TagColor => GENRE_COLOURS[genre] ?? "gray";

/** A value a select cell shows as a coloured tag. */
export type Tag = { id: string; name: string; color: TagColor };

/** Whether a title is still coming out: airing now, not out yet, or out in full. */
export const RUNS: Tag[] = [
  { id: "airing", name: "Airing", color: "green" },
  { id: "upcoming", name: "Upcoming", color: "purple" },
  { id: "ended", name: "Ended", color: "gray" },
  { id: "released", name: "Released", color: "gray" },
];
const run = (id: string) => RUNS.find((r) => r.id === id)!;

export function runOf(e: Pick<LibraryEntry, "title">, today = toISODate(new Date())): Tag {
  if (e.title.airing) return run("airing");
  if (e.title.releasedOn === null || e.title.releasedOn > today) return run("upcoming");
  return run(e.title.kind === "movie" ? "released" : "ended");
}

const duration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
};

/** How long it runs: a film's length, or a show's per episode. Empty when TMDB doesn't say. */
export function lengthText(e: Pick<LibraryEntry, "title">): string {
  const minutes = e.title.runtimeMinutes;
  if (minutes === null || minutes === 0) return "";
  return e.title.kind === "movie" ? duration(minutes) : `${duration(minutes)} an episode`;
}

/** A rating as it is read: "8.5", "8.0", and "10", as MyDramaList writes its scores. */
export const ratingText = (rating: number): string => (rating === MAX_RATING ? String(rating) : rating.toFixed(1));

/** From red to green, the same wherever a rating is given or shown. */
export const ratingColor = (rating: number): TagColor => (rating >= 8.5 ? "green" : rating >= 7 ? "blue" : rating >= 5 ? "yellow" : rating >= 3 ? "orange" : "red");

/** A rating as a table's property: filtered by a span on a slider, drawn as a tag in its colour. */
export const RATING_PROPERTY: Property = {
  id: "rating",
  name: "Rating",
  type: "number",
  min: 0.5,
  max: MAX_RATING,
  step: 0.5,
  format: (rating) => ({ text: `★ ${ratingText(rating)}`, color: ratingColor(rating) }),
};
