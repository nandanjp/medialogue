/** What the public API returns: only what an author chose to publish. Shared with the SPA. */
import type { TitleSummary } from "../library/shared.ts";
import type { PublicAuthor } from "../people/shared.ts";
import type { Block } from "../reviews/model.ts";
import type { Header } from "../reviews/shared.ts";

export type PublicReviewSummary = {
  title: TitleSummary;
  season: number | null;
  seasonName: string | null;
  rating: number | null;
  verdict: string;
  excerpt: string;
  header: Header;
  publishedAt: string;
};

export type PublicProfile = { author: PublicAuthor; reviews: PublicReviewSummary[] };

export type PublicReview = PublicReviewSummary & { author: PublicAuthor; blocks: Block[]; updatedAt: string };
