import { STATUSES, type Status } from "../../src/library/shared.ts";
import { BROWSE_KINDS, BROWSE_SORTS, THEME_KEYS, type BrowseFilters, type BrowseKind, type BrowseSort, type ThemeKey } from "../../src/discover/shared.ts";
import { createContext, createElement, useContext, useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from "react";

const NAVIGATE = "medialogue:navigate";

/** A few path shapes do not justify a router dependency; history is driven directly. */
export function useLocation(): { path: string; search: string } {
  const read = () => ({ path: window.location.pathname, search: window.location.search });
  const [location, setLocation] = useState(read);
  useEffect(() => {
    const onChange = () => setLocation(read());
    window.addEventListener("popstate", onChange);
    window.addEventListener(NAVIGATE, onChange);
    return () => {
      window.removeEventListener("popstate", onChange);
      window.removeEventListener(NAVIGATE, onChange);
    };
  }, []);
  return location;
}

export function navigate(to: string, { replace = false }: { replace?: boolean } = {}): void {
  if (replace) window.history.replaceState({}, "", to);
  else window.history.pushState({}, "", to);
  window.dispatchEvent(new Event(NAVIGATE));
}

/** A real `<a href>`, so a page can open in a new tab, that moves within the app on a plain click. */
export function Link({ href, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return createElement("a", {
    href,
    ...props,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event);
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(href);
    },
  });
}

export type Route =
  | { page: "home" }
  | { page: "search"; query: string; filters: SearchFilters }
  | { page: "library"; statuses: Status[] }
  | { page: "title"; kind: "tv" | "movie"; id: number }
  | { page: "season"; id: number; season: number }
  | { page: "person"; id: number }
  | { page: "reviews" }
  | { page: "discover"; kind: BrowseKind | null }
  | { page: "community"; kind: BrowseKind | null }
  | { page: "browse"; filters: BrowseFilters }
  | { page: "settings"; section: SettingsSection }
  | { page: "public-profile"; handle: string }
  | { page: "public-review"; handle: string; slug: string }
  | { page: "review"; kind: "tv" | "movie"; id: number; season: number | null }
  | { page: "not-found" };

/** `?kind=` as a Discover kind, or null for everything (and for anything unknown). */
function kindFrom(search: string): BrowseKind | null {
  const kind = new URLSearchParams(search).get("kind");
  return (BROWSE_KINDS as readonly string[]).includes(kind ?? "") ? (kind as BrowseKind) : null;
}

export function parseRoute(path: string, search: string): Route {
  if (path === "/") return { page: "home" };
  const at = /^\/@([a-z0-9_]+)(?:\/([a-z0-9-]+))?\/?$/.exec(path);
  if (at !== null) return at[2] === undefined ? { page: "public-profile", handle: at[1]! } : { page: "public-review", handle: at[1]!, slug: at[2] };
  // The catalogue: a kind to browse, or once a name is typed, what is found by it. /search and
  // /discover/browse are its older addresses.
  if (path === "/catalogue" || path === "/search" || path === "/discover/browse") {
    const q = new URLSearchParams(search);
    const query = (q.get("q") ?? "").trim();
    if (query !== "") return { page: "search", query, filters: searchFiltersFrom(q) };
    return { page: "browse", filters: filtersFrom(q) };
  }
  if (path === "/library") {
    // A comma list, so a filtered view can be bookmarked; unknown names are dropped.
    const wanted = (new URLSearchParams(search).get("status") ?? "").split(",");
    return { page: "library", statuses: STATUSES.filter((s) => wanted.includes(s)) };
  }
  if (path === "/reviews") return { page: "reviews" };
  if (path === "/discover") return { page: "discover", kind: kindFrom(search) };
  if (path === "/discover/reviews") return { page: "community", kind: kindFrom(search) };
  const settings = /^\/settings(?:\/(profile|appearance))?$/.exec(path);
  if (settings !== null) return { page: "settings", section: (settings[1] as SettingsSection | undefined) ?? "account" };
  const review = /^\/review\/(tv|movie)\/(\d+)$/.exec(path);
  if (review !== null) {
    const season = Number(new URLSearchParams(search).get("season"));
    return { page: "review", kind: review[1] as "tv" | "movie", id: Number(review[2]), season: Number.isInteger(season) && season > 0 ? season : null };
  }
  const season = /^\/title\/tv\/(\d+)\/season\/(\d+)$/.exec(path);
  if (season !== null) return { page: "season", id: Number(season[1]), season: Number(season[2]) };
  const person = /^\/person\/(\d+)$/.exec(path);
  if (person !== null) return { page: "person", id: Number(person[1]) };
  const title = /^\/title\/(tv|movie)\/(\d+)$/.exec(path);
  if (title !== null) return { page: "title", kind: title[1] as "tv" | "movie", id: Number(title[2]) };
  return { page: "not-found" };
}

/** Settings' parts, each an address of its own (the kit's TabNav: links, not switches). */
export type SettingsSection = "account" | "profile" | "appearance";
export const settingsPath = (section: SettingsSection): string => (section === "account" ? "/settings" : `/settings/${section}`);

export const libraryPath = (statuses: Status[] = []): string => (statuses.length === 0 ? "/library" : `/library?status=${statuses.join(",")}`);
export const reviewPath = (kind: "tv" | "movie", id: number, season: number | null = null): string => `/review/${kind}/${id}${season === null ? "" : `?season=${season}`}`;
export const titlePath = (kind: "tv" | "movie", id: number): string => `/title/${kind}/${id}`;
/** One season of a series, with its episodes. */
export const seasonPath = (id: number, season: number): string => `/title/tv/${id}/season/${season}`;
/** A person's page: an actor's or director's work. */
export const personPath = (id: number): string => `/person/${id}`;
/** How search results are narrowed and ordered: all on the client, over what TMDB found (its search takes a name only). */
export type SearchFilters = { type: "all" | "tv" | "movie"; labels: string[]; from: number | null; to: number | null; sort: "relevance" | "rating" | "newest" };
export const NO_SEARCH_FILTERS: SearchFilters = { type: "all", labels: [], from: null, to: null, sort: "relevance" };

function searchFiltersFrom(q: URLSearchParams): SearchFilters {
  const type = q.get("type");
  const sort = q.get("sort");
  return {
    type: type === "tv" || type === "movie" ? type : "all",
    labels: (q.get("labels") ?? "").split(",").filter((l) => l !== "").slice(0, 8),
    from: yearOf(q.get("from")),
    to: yearOf(q.get("to")),
    sort: sort === "rating" || sort === "newest" ? sort : "relevance",
  };
}

/** A search's address: the words, and whatever narrows or orders them that is not the default. */
export const searchPath = (query: string, f: SearchFilters = NO_SEARCH_FILTERS): string => {
  const q = new URLSearchParams();
  if (query !== "") q.set("q", query);
  if (f.type !== "all") q.set("type", f.type);
  if (f.labels.length > 0) q.set("labels", f.labels.join(","));
  if (f.from !== null) q.set("from", String(f.from));
  if (f.to !== null) q.set("to", String(f.to));
  if (f.sort !== "relevance") q.set("sort", f.sort);
  return q.size === 0 ? "/catalogue" : `/catalogue?${q.toString()}`;
};

/** One step of the trail in the top bar. Without `href` it is where you are. */
export type Crumb = { label: string; href?: string };

export const CrumbsContext = createContext<(crumbs: Crumb[]) => void>(() => {});

/** Puts a page's trail in the top bar while the page shows. */
export function useCrumbs(crumbs: Crumb[]): void {
  const set = useContext(CrumbsContext);
  const key = JSON.stringify(crumbs);
  useEffect(() => {
    set(JSON.parse(key) as Crumb[]);
  }, [set, key]);
}

const yearOf = (v: string | null) => (v !== null && /^\d{4}$/.test(v) ? Number(v) : null);

/** Browse filters from the address, forgiving anything malformed rather than failing. */
export function filtersFrom(q: URLSearchParams): BrowseFilters {
  const kind = q.get("kind");
  const sort = q.get("sort");
  const rating = Number(q.get("rating"));
  return {
    kind: (BROWSE_KINDS as readonly string[]).includes(kind ?? "") ? (kind as BrowseKind) : "kdrama",
    genres: (q.get("genres") ?? "").split(",").filter((g) => /^\d+$/.test(g)).map(Number).slice(0, 10),
    themes: (q.get("themes") ?? "").split(",").filter((t): t is ThemeKey => (THEME_KEYS as string[]).includes(t)).slice(0, 3),
    from: yearOf(q.get("from")),
    to: yearOf(q.get("to")),
    airing: q.get("airing") === "1",
    rating: rating >= 1 && rating <= 9.5 && rating % 0.5 === 0 ? rating : null,
    sort: (BROWSE_SORTS as readonly string[]).includes(sort ?? "") ? (sort as BrowseSort) : "popular",
  };
}

/** Discover, as a whole or for one kind (its tab). */
export const discoverPath = (kind: BrowseKind | null): string => (kind === null ? "/discover" : `/discover?kind=${kind}`);
/** People's published reviews, of one kind or all. */
export const reviewsFeedPath = (kind: BrowseKind | null): string => (kind === null ? "/discover/reviews" : `/discover/reviews?kind=${kind}`);

/** The address of a browse, naming only what differs from the defaults. */
export function browsePath(f: BrowseFilters): string {
  const q = new URLSearchParams({ kind: f.kind });
  if (f.genres.length > 0) q.set("genres", f.genres.join(","));
  if (f.themes.length > 0) q.set("themes", f.themes.join(","));
  if (f.from !== null) q.set("from", String(f.from));
  if (f.to !== null) q.set("to", String(f.to));
  if (f.airing) q.set("airing", "1");
  if (f.rating !== null) q.set("rating", String(f.rating));
  if (f.sort !== "popular") q.set("sort", f.sort);
  return `/catalogue?${q.toString()}`;
}
