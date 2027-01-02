/** What the reviews API returns. Shared with the SPA, so it imports only types. */
import type { TitleSummary } from "../library/shared.ts";
import type { Block } from "./model.ts";

export type ReviewSummary = {
  title: TitleSummary;
  /** Null for the title as a whole. */
  season: number | null;
  /** Out of ten, 0.5–10 in halves, or null when unrated. */
  rating: number | null;
  verdict: string;
  /** The opening words, never from inside a spoiler. */
  excerpt: string;
  /** The picture across the top: an upload, or a still of the title from TMDB. */
  header: Header;
  visibility: Visibility;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Header = { imageId: string } | { backdropPath: string } | null;
export type Visibility = "private" | "public";

export type Review = ReviewSummary & { blocks: Block[]; revision: number };

export const MAX_VERDICT = 200;
/** Ratings are out of this, in halves, as MyDramaList's and TMDB's scores are (ADR-0021). */
export const MAX_RATING = 10;
