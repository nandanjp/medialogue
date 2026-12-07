import { useEffect, useState } from "react";
import { Clapperboard, Search as SearchIcon, Star, User } from "lucide-react";
import { api } from "../api.ts";
import { labelFor, tmdbImage, type PersonResult, type SearchResult } from "../../../src/catalog/shared.ts";
import { STATUS_LABELS } from "../../../src/library/shared.ts";
import { personPath, searchPath, titlePath } from "../routing.ts";
import { useLibraryKeys } from "./library-keys.ts";
import { useGenreNames } from "@/components/title-rows.tsx";
import { StatusBadge } from "@/components/status-badge.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { Button, type SpotlightItem } from "@kujoforall/paper-ui";

/** Long enough to skip the letters of a word being typed, short enough to feel live. */
const DEBOUNCE_MS = 250;
const TITLES = 6;
const PEOPLE = 3;
/** Votes a TMDB score needs before it is shown: from fewer, it means little. */
const MIN_VOTES = 10;

const scoreOf = (r: SearchResult) => (r.score !== null && r.votes >= MIN_VOTES ? r.score : null);
const countryOf = (r: SearchResult) => (r.originCountries[0] === undefined ? null : (new Intl.DisplayNames(["en"], { type: "region" }).of(r.originCountries[0]) ?? null));

/** A poster or photo; a blank of the same shape when TMDB has none, so every row lines up. */
function Thumb({ path, person = false }: { path: string | null; person?: boolean }) {
  return path === null ? (
    <span className="grid aspect-[2/3] place-items-center text-ink-tertiary">{person && <User className="size-4" aria-hidden />}</span>
  ) : (
    <img src={tmdbImage(path, "w185")} alt="" loading="lazy" className="aspect-[2/3]" />
  );
}

/** A title's row line: what it is, when, and how it is rated. */
function detailOf(r: SearchResult, status: keyof typeof STATUS_LABELS | null): string {
  const score = scoreOf(r);
  return [labelFor(r), r.year, score === null ? null : `★ ${score.toFixed(1)}`, status === null ? null : STATUS_LABELS[status]].filter((x) => x !== null).join(" · ");
}

/** Beside the list: the highlighted title's still, facts and story, and Add when it is not in the library. */
function TitlePreview({ r, genres, status, onAdd }: { r: SearchResult; genres: string[]; status: keyof typeof STATUS_LABELS | null; onAdd: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const score = scoreOf(r);
  const picture = r.backdropPath ?? r.posterPath;
  return (
    <div className="grid gap-3 p-4">
      {picture !== null && <img src={tmdbImage(picture, r.backdropPath !== null ? "w780" : "w342")} alt="" className="aspect-video w-full rounded-small bg-tint-hover object-cover" />}
      <div className="grid gap-1">
        <p className="text-lg font-semibold leading-snug text-ink">{r.name}</p>
        {r.originalName !== r.name && (
          <p className="text-sm text-ink-tertiary" lang={r.originalLanguage}>
            {r.originalName}
          </p>
        )}
      </div>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-secondary">
        <TitleLabel title={r} size="sm" />
        {r.year !== null && <span className="tabular-nums">{r.year}</span>}
        {countryOf(r) !== null && <span>{countryOf(r)}</span>}
        {score !== null && (
          <span className="flex items-center gap-0.5 tabular-nums">
            <Star className="size-3 fill-current text-tag-yellow-ink" aria-hidden />
            {score.toFixed(1)}
            <span className="text-ink-tertiary">({r.votes.toLocaleString()})</span>
          </span>
        )}
      </p>
      {genres.length > 0 && <p className="text-caption text-ink-tertiary">{genres.join(" · ")}</p>}
      {r.overview !== "" && <p className="line-clamp-6 text-sm leading-relaxed text-ink-secondary">{r.overview}</p>}
      <div className="flex items-center gap-2 pt-1">
        {status !== null ? (
          <StatusBadge status={status} />
        ) : (
          <Button
            size="sm"
            variant="primary"
            loading={busy}
            // The search field keeps the keyboard.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              setBusy(true);
              void onAdd().finally(() => setBusy(false));
            }}
          >
            Add to Plan to watch
          </Button>
        )}
        <span className="text-caption text-ink-tertiary">↵ to open</span>
      </div>
    </div>
  );
}

function PersonPreview({ p }: { p: PersonResult }) {
  return (
    <div className="grid gap-3 p-4">
      <div className="w-32 overflow-hidden rounded-small bg-tint-hover">
        <Thumb path={p.profilePath} person />
      </div>
      <div className="grid gap-1">
        <p className="text-lg font-semibold leading-snug text-ink">{p.name}</p>
        {p.department !== "" && <p className="text-sm text-ink-secondary">{p.department}</p>}
      </div>
      {p.knownFor.length > 0 && (
        <div className="grid gap-1">
          <p className="text-caption font-medium text-ink-tertiary">Known for</p>
          <ul className="grid gap-0.5 text-sm text-ink-secondary">
            {p.knownFor.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        </div>
      )}
      <span className="text-caption text-ink-tertiary">↵ to see their work</span>
    </div>
  );
}

/**
 * ⌘K's search of the catalogue (step 27): what TMDB finds for what is typed, as the
 * picker's items (going to a title, or a person), each with a line of details and
 * a preview beside the list on a wide screen, and Add on titles not yet in the
 * library. Searched once typing rests; a search that is superseded is dropped.
 */
export function useGlobalSearch(open: boolean) {
  const library = useLibraryKeys();
  const genreName = useGenreNames();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; titles: SearchResult[]; people: PersonResult[] } | null>(null);
  const loading = open && query.length >= 2 && found?.query !== query;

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

  const titles: SpotlightItem[] = (found?.titles ?? []).map((r) => {
    const status = library.status(r.kind, r.externalId);
    const add = () => library.add(r.kind, r.externalId);
    const genres = r.genreIds.map((id) => genreName.get(id)).filter((n): n is string => n !== undefined);
    return {
      key: titlePath(r.kind, r.externalId),
      label: r.name,
      image: <Thumb path={r.posterPath} />,
      detail: detailOf(r, status),
      preview: <TitlePreview r={r} genres={genres} status={status} onAdd={add} />,
      action: status === null ? { label: "Add", onAction: add } : undefined,
    };
  });
  const people: SpotlightItem[] = (found?.people ?? []).map((p) => ({
    key: personPath(p.id),
    label: p.name,
    image: <Thumb path={p.profilePath} person />,
    detail: [p.department, ...p.knownFor.slice(0, 2)].filter((x) => x !== "").join(" · "),
    preview: <PersonPreview p={p} />,
  }));
  // Someone named exactly what was typed, and no title so named, is who was meant: people first
  // then, titles first otherwise ("goblin" is a title before it is a stage name).
  const exactly = (name: string) => name.toLowerCase() === found?.query.toLowerCase();
  const named = found !== null && found.people.some((p) => exactly(p.name)) && !found.titles.some((r) => exactly(r.name) || exactly(r.originalName));
  const previewPlaceholder = (
    <span className="grid justify-items-center gap-2">
      <Clapperboard className="size-6 text-ink-disabled" aria-hidden />
      Type a show, film or person to see it here, with its story and score.
    </span>
  );
  const items: SpotlightItem[] = named ? [...people, ...titles] : [...titles, ...people];
  // Last, the way to everything found, in the catalogue with its filters.
  if (found !== null && (found.titles.length > 0 || found.people.length > 0))
    items.push({ key: searchPath(found.query), label: `See all results for “${found.query}”`, icon: SearchIcon, hint: "in the catalogue" });
  return { onQueryChange: setQuery, previewPlaceholder, found: { group: "Shows, films and people", items, loading } };
}
