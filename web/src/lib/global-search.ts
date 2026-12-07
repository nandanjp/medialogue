import { api } from "../api.ts";
import { labelFor, tmdbImage, type SearchResult } from "../../../src/catalog/shared.ts";
import { STATUS_LABELS } from "../../../src/library/shared.ts";
import { personPath, titlePath } from "../routing.ts";
import { useLibraryKeys } from "./library-keys.ts";
import { createElement, useEffect, useState } from "react";
import type { SpotlightItem } from "@kujoforall/paper-ui";

/** Long enough to skip the letters of a word being typed, short enough to feel live. */
const DEBOUNCE_MS = 250;
const TITLES = 6;
const PEOPLE = 2;

/** A poster or photo; a blank of the same shape when TMDB has none, so every row lines up. */
const poster = (path: string | null) =>
  path === null ? createElement("span", { className: "block aspect-[2/3] bg-tint-hover" }) : createElement("img", { src: tmdbImage(path, "w185"), alt: "", loading: "lazy", className: "aspect-[2/3]" });
const hintFor = (r: SearchResult) => [labelFor(r), r.year].filter((x) => x !== null).join(" · ");

/**
 * ⌘K's search of the catalogue (step 27): what TMDB finds for what is typed, as the
 * picker's items (going to a title, or a person) with Add on titles not yet in the
 * library. Whatever is typed is searched once it rests; a search that is superseded
 * is dropped.
 */
export function useGlobalSearch(open: boolean) {
  const library = useLibraryKeys();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; titles: SearchResult[]; people: { id: number; name: string; profilePath: string | null; department: string }[] } | null>(null);
  const loading = open && query !== "" && found?.query !== query;

  useEffect(() => {
    if (!open || query.length < 2) {
      setFound(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api.search(query, 1, controller.signal).then(
        (page) => setFound({ query, titles: page.results.slice(0, TITLES), people: (page.people ?? []).slice(0, PEOPLE) }),
        () => {
          if (!controller.signal.aborted) setFound({ query, titles: [], people: [] });
        },
      );
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const items: SpotlightItem[] =
    found === null
      ? []
      : [
          ...found.titles.map((r) => {
            const status = library.status(r.kind, r.externalId);
            return {
              key: titlePath(r.kind, r.externalId),
              label: r.name,
              hint: status === null ? hintFor(r) : `${hintFor(r)} · ${STATUS_LABELS[status]}`,
              image: poster(r.posterPath),
              action: status === null ? { label: "Add", onAction: () => library.add(r.kind, r.externalId) } : undefined,
            };
          }),
          ...found.people.map((p) => ({ key: personPath(p.id), label: p.name, hint: p.department, image: poster(p.profilePath) })),
        ];
  return { onQueryChange: setQuery, found: { group: "Shows, films and people", items, loading: loading && query.length >= 2 } };
}
