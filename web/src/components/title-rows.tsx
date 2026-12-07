import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Plus, Star } from "lucide-react";
import { api } from "../api.ts";
import { Link, titlePath } from "../routing.ts";
import { tmdbImage, type SearchResult } from "../../../src/catalog/shared.ts";
import type { Genre } from "../../../src/discover/shared.ts";
import { POSTER_GRID, PosterCard } from "@/components/poster-row.tsx";
import { StatusBadge } from "@/components/status-badge.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { Button, Checkbox, Image, RankedList, Tooltip } from "@kujoforall/paper-ui";
import type { Selection } from "@kujoforall/paper-ui/hooks/use-selection";

/** Votes a TMDB score needs before it is shown: from fewer, it means little. */
const MIN_VOTES = 10;

/** A title's still, wide like the row; its poster, cut to the same shape, when TMDB has no still. */
const still = (item: SearchResult) => (item.backdropPath !== null ? tmdbImage(item.backdropPath, "w300") : item.posterPath !== null ? tmdbImage(item.posterPath, "w185") : null);

/** Genre names for both series and films, asked for once and kept: a list can mix them (search, a person's titles). */
let genreNames: Map<number, string> | null = null;
export function useGenreNames(): Map<number, string> {
  const [names, setNames] = useState(genreNames ?? new Map<number, string>());
  useEffect(() => {
    if (genreNames !== null) return;
    void Promise.all([api.genres("tv"), api.genres("movie")]).then(
      ([tv, movie]: Genre[][]) => {
        genreNames = new Map([...tv!, ...movie!].map((g) => [g.id, g.name]));
        setNames(genreNames);
      },
      () => {},
    );
  }, []);
  return names;
}

/* Titles as the catalogue shows them, for any long list of them (the catalogue,
   search, a person's work): a ranked list in MyDramaList's manner (a still, the
   titles, label, year, country and score, genres and a line of story, and the
   library status or + Add), or a grid of posters. */
export function TitleRows({
  label,
  items,
  view,
  numbered = false,
  marker,
  role,
  selection = null,
}: {
  /** Names the list for a screen reader. */
  label: string;
  items: SearchResult[];
  view: "list" | "grid";
  numbered?: boolean;
  /** In the number's place: a date, when the list is ordered by one. */
  marker?: (item: SearchResult) => ReactNode;
  /** A part or job beside each title, on a person's page, as said: "as Yoon Se-ri", "Director". */
  role?: (item: SearchResult) => string | null;
  /** While picking several to add (useAddMany): a row is a tick box, not a link; those in the library are not offered. */
  selection?: Selection | null;
}) {
  const library = useLibraryKeys();
  const genreName = useGenreNames();
  // Picking is done in the list, where each row has room for its tick box.
  if (view === "grid" && selection === null)
    return (
      <ul className={POSTER_GRID} aria-label={label}>
        {items.map((item, i) => (
          // Rising in one after another, as the list's rows do; the stagger stops growing after a dozen.
          <li key={`${item.kind}:${item.externalId}`} className="animate-rise-in [animation-fill-mode:both]" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
            <PosterCard item={item} owned={library.has(item.kind, item.externalId)} onAdd={() => library.add(item.kind, item.externalId)} />
          </li>
        ))}
      </ul>
    );
  return (
    <RankedList
      label={label}
      numbered={numbered}
      imageShape="wide"
      imageSize="lg"
      link={Link}
      items={items.map((item) => {
        const key = `${item.kind}:${item.externalId}`;
        const status = library.status(item.kind, item.externalId);
        const picking = selection !== null && status === null;
        return {
        key,
        selected: picking && selection.ids.has(key),
        href: picking ? undefined : titlePath(item.kind, item.externalId),
        // The name whole; the original after it on the same line, cut short rather than wrapping.
        title: (
          <>
          {picking && (
            // The whole row picks: a button stretched over it, as the link would be. For a pointer only: the tick box is the control to the keyboard and to a screen reader.
            <button type="button" tabIndex={-1} aria-hidden className="stretched-link float-left size-0 p-0" onClick={(e) => selection.toggle(key, e.shiftKey)} />
          )}
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className="min-w-0 max-w-full shrink-0 truncate">{item.name}</span>
            {item.originalName !== item.name && (
              <span className="min-w-0 truncate font-normal text-ink-tertiary max-sm:hidden" lang={item.originalLanguage}>
                {item.originalName}
              </span>
            )}
          </span>
          </>
        ),
        marker: marker?.(item),
        image: <Image src={still(item)} alt="" aspect={16 / 9} loading="lazy" className="rounded-none" />,
        meta: <Facts item={item} genreName={genreName} role={role?.(item) ?? null} />,
        trailing: picking ? (
          <Checkbox checked={selection.ids.has(key)} onCheckedChange={() => selection.toggle(key, false)} aria-label={`Pick ${item.name}`} />
        ) : (
          <Owned status={status} onAdd={() => library.add(item.kind, item.externalId)} name={item.name} />
        ),
      };
      })}
    />
  );
}

/** A listed title's facts: its label, year, country and score on one line, its genres and a line or two of story under them. */
function Facts({ item, genreName, role }: { item: SearchResult; genreName: Map<number, string>; role: string | null }) {
  const names = useMemo(() => item.genreIds.map((id) => genreName.get(id)).filter((n): n is string => n !== undefined), [item.genreIds, genreName]);
  const country = item.originCountries[0];
  return (
    <>
      <TitleLabel title={item} size="sm" />
      {item.year !== null && <span className="tabular-nums">{item.year}</span>}
      {country !== undefined && <span className="max-sm:hidden">{new Intl.DisplayNames(["en"], { type: "region" }).of(country)}</span>}
      {item.score !== null && item.votes >= MIN_VOTES && (
        <span className="flex items-center gap-0.5 tabular-nums" aria-label={`Scored ${item.score} out of 10 on TMDB, from ${item.votes} votes`}>
          <Star className="size-3 fill-current text-tag-yellow-ink" aria-hidden />
          {item.score.toFixed(1)}
          <span className="text-ink-tertiary max-sm:hidden">({item.votes.toLocaleString()})</span>
        </span>
      )}
      {role !== null && role !== "" && <span className="min-w-0 basis-full truncate text-ink">{role}</span>}
      {names.length > 0 && <span className="min-w-0 basis-full truncate text-ink-tertiary">{names.join(" · ")}</span>}
      {item.overview !== "" && <span className="mt-0.5 line-clamp-2 basis-full text-sm text-ink-secondary max-sm:hidden">{item.overview}</span>}
    </>
  );
}

/** Where a title stands in the library (its status), or + to plan to watch it. */
function Owned({ status, onAdd, name }: { status: ReturnType<ReturnType<typeof useLibraryKeys>["status"]>; onAdd: () => Promise<void>; name: string }) {
  const [busy, setBusy] = useState(false);
  if (status !== null) return <StatusBadge status={status} />;
  return (
    <Tooltip content="Add to Plan to watch" side="left">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Add ${name} to Plan to watch`}
        loading={busy}
        onClick={() => {
          setBusy(true);
          void onAdd().finally(() => setBusy(false));
        }}
      >
        <Plus />
      </Button>
    </Tooltip>
  );
}

const VIEW_KEY = "medialogue-catalogue-view";
/** List or posters, remembered across the catalogue, search and a person's work. */
export function useTitleView(): ["list" | "grid", (v: "list" | "grid") => void] {
  const [view, setView] = useState<"list" | "grid">(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list";
    } catch {
      return "list";
    }
  });
  return [
    view,
    (v) => {
      setView(v);
      try {
        localStorage.setItem(VIEW_KEY, v);
      } catch {
        // A view that is not remembered is still the one shown.
      }
    },
  ];
}
