import { STATUSES, type Status } from "../../src/library/shared.ts";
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
  | { page: "search"; query: string }
  | { page: "library"; statuses: Status[] }
  | { page: "title"; kind: "tv" | "movie"; id: number }
  | { page: "reviews" }
  | { page: "discover" }
  | { page: "settings" }
  | { page: "public-profile"; handle: string }
  | { page: "public-review"; handle: string; slug: string }
  | { page: "review"; kind: "tv" | "movie"; id: number; season: number | null }
  | { page: "not-found" };

export function parseRoute(path: string, search: string): Route {
  if (path === "/") return { page: "home" };
  const at = /^\/@([a-z0-9_]+)(?:\/([a-z0-9-]+))?\/?$/.exec(path);
  if (at !== null) return at[2] === undefined ? { page: "public-profile", handle: at[1]! } : { page: "public-review", handle: at[1]!, slug: at[2] };
  if (path === "/search") return { page: "search", query: new URLSearchParams(search).get("q") ?? "" };
  if (path === "/library") {
    // A comma list, so a filtered view can be bookmarked; unknown names are dropped.
    const wanted = (new URLSearchParams(search).get("status") ?? "").split(",");
    return { page: "library", statuses: STATUSES.filter((s) => wanted.includes(s)) };
  }
  if (path === "/reviews") return { page: "reviews" };
  if (path === "/discover") return { page: "discover" };
  if (path === "/settings") return { page: "settings" };
  const review = /^\/review\/(tv|movie)\/(\d+)$/.exec(path);
  if (review !== null) {
    const season = Number(new URLSearchParams(search).get("season"));
    return { page: "review", kind: review[1] as "tv" | "movie", id: Number(review[2]), season: Number.isInteger(season) && season > 0 ? season : null };
  }
  const title = /^\/title\/(tv|movie)\/(\d+)$/.exec(path);
  if (title !== null) return { page: "title", kind: title[1] as "tv" | "movie", id: Number(title[2]) };
  return { page: "not-found" };
}

export const libraryPath = (statuses: Status[] = []): string => (statuses.length === 0 ? "/library" : `/library?status=${statuses.join(",")}`);
export const reviewPath = (kind: "tv" | "movie", id: number, season: number | null = null): string => `/review/${kind}/${id}${season === null ? "" : `?season=${season}`}`;
export const titlePath = (kind: "tv" | "movie", id: number): string => `/title/${kind}/${id}`;
export const searchPath = (query: string): string => (query === "" ? "/search" : `/search?q=${encodeURIComponent(query)}`);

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
