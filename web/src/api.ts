import type { SessionUser } from "../../src/auth/account.ts";
import type { CatalogKind, SearchPage, TitleDetail } from "../../src/catalog/shared.ts";
import type { LibraryEntry, Progress, Status } from "../../src/library/shared.ts";
import { libraryChanged } from "@/lib/library-events.ts";
import type { Header, Review, ReviewSummary, Visibility } from "../../src/reviews/shared.ts";
import type { CommunityPage, CommunityReview, PublicProfile, PublicReview } from "../../src/public/shared.ts";
import type { DiscoverRow, Genre } from "../../src/discover/shared.ts";

export type Account = SessionUser;

export class SignedOut extends Error {}
export class NotFound extends Error {}

/** The server's own wording when it has some; it is written for people. */
async function request<T>(method: string, path: string, signal?: AbortSignal, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  if (res.status === 401) throw new SignedOut();
  if (res.status === 404) throw new NotFound();
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Something went wrong (${res.status}).`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const seasonQuery = (season: number | null) => (season === null ? "" : `?season=${season}`);

/** Every change to the library is announced, so the shell's shows on the go and ⌘K catch up at once. */
const changed = <T,>(value: T): T => {
  libraryChanged();
  return value;
};

export const api = {
  me: () => request<Account>("GET", "/api/auth/me"),
  signOut: () => request<void>("POST", "/api/auth/sign-out"),
  signOutEverywhere: () => request<void>("POST", "/api/auth/sign-out-everywhere"),
  saveProfile: (profile: { handle?: string; publicName?: string }) => request<{ handle: string | null; publicName: string | null }>("PATCH", "/api/profile", undefined, profile),
  recentReviews: (after: string | null) => request<CommunityPage>("GET", after === null ? "/api/public/reviews" : `/api/public/reviews?after=${encodeURIComponent(after)}`),
  titleReviews: (kind: CatalogKind, id: number) => request<CommunityReview[]>("GET", `/api/public/titles/${kind}/${id}/reviews`),
  publicProfile: (handle: string) => request<PublicProfile>("GET", `/api/public/people/${encodeURIComponent(handle)}`),
  publicReview: (handle: string, slug: string) => request<PublicReview>("GET", `/api/public/people/${encodeURIComponent(handle)}/reviews/${encodeURIComponent(slug)}`),
  deleteAccount: (confirm: string) => request<void>("DELETE", "/api/auth/account", undefined, { confirm }),
  search: (query: string, page: number, signal?: AbortSignal) =>
    request<SearchPage>("GET", `/api/catalog/search?q=${encodeURIComponent(query)}&page=${page}`, signal),
  title: (kind: CatalogKind, id: number) => request<TitleDetail>("GET", `/api/catalog/${kind}/${id}`),
  library: (status?: Status) => request<LibraryEntry[]>("GET", status === undefined ? "/api/library" : `/api/library?status=${status}`),
  entry: (kind: CatalogKind, id: number) => request<{ entry: LibraryEntry | null }>("GET", `/api/library/${kind}/${id}`).then((r) => r.entry),
  setEntry: (kind: CatalogKind, id: number, status: Status, progress?: Progress | null) =>
    request<LibraryEntry>("PUT", `/api/library/${kind}/${id}`, undefined, progress === undefined ? { status } : { status, progress }).then(changed),
  watchedNext: (kind: CatalogKind, id: number) => request<LibraryEntry>("POST", `/api/library/${kind}/${id}/next`).then(changed),
  removeEntry: (kind: CatalogKind, id: number) => request<void>("DELETE", `/api/library/${kind}/${id}`).then(changed),
  reviews: () => request<ReviewSummary[]>("GET", "/api/reviews"),
  browse: (query: string, page: number, signal?: AbortSignal) => request<SearchPage>("GET", `/api/discover/browse?${query}&page=${page}`, signal),
  genres: (type: "tv" | "movie") => request<Genre[]>("GET", `/api/discover/genres?type=${type}`),
  discover: (rows?: string[]) => request<DiscoverRow[]>("GET", rows === undefined ? "/api/discover" : `/api/discover?rows=${rows.join(",")}`),
  backdrops: (kind: CatalogKind, id: number) => request<string[]>("GET", `/api/catalog/${kind}/${id}/backdrops`),
  reviewsOf: (kind: CatalogKind, id: number) => request<ReviewSummary[]>("GET", `/api/reviews/${kind}/${id}`),
  review: (kind: CatalogKind, id: number, season: number | null) => request<{ review: Review | null }>("GET", `/api/reviews/${kind}/${id}/review${seasonQuery(season)}`).then((r) => r.review),
  saveReviewDetails: (kind: CatalogKind, id: number, season: number | null, details: { rating?: number | null; verdict?: string; header?: Header; visibility?: Visibility }) =>
    request<Review>("PATCH", `/api/reviews/${kind}/${id}/review${seasonQuery(season)}`, undefined, details),
  deleteReview: (kind: CatalogKind, id: number, season: number | null) => request<void>("DELETE", `/api/reviews/${kind}/${id}/review${seasonQuery(season)}`),
};

/** A full navigation, not fetch: the browser has to follow Google's redirects. */
export const signInUrl = (returnTo: string): string => `/api/auth/google/start?return=${encodeURIComponent(returnTo)}`;
