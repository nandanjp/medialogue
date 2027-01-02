import { useEffect, useMemo, useRef, useState } from "react";
import { LibraryBig } from "lucide-react";
import { api } from "./api.ts";
import { libraryPath, Link, navigate, useCrumbs } from "./routing.ts";
import { STATUSES, STATUS_LABELS, formatProgress, type LibraryEntry, type Status } from "../../src/library/shared.ts";
import { labelFor, tmdbImage } from "../../src/catalog/shared.ts";
import { STATUS_COLOR } from "@/components/status-badge.tsx";
import { LABEL_COLOURS } from "@/components/title-label.tsx";
import { Poster } from "@/components/poster.tsx";
import { RatingTag } from "@/components/rating.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { LibraryPeek } from "@/components/library-peek.tsx";
import { LIBRARY_CHANGED } from "@/lib/library-events.ts";
import { genreColor, lengthText, RATINGS, RUNS, runOf } from "@/lib/library-facts.ts";
import { useSavedViews } from "@/lib/saved-views.ts";
import { Badge, Button, Database, EmptyState, FilterButton, Loading, Page, PageHeader, SearchField, Skeleton, SortButton, useToast } from "@kujoforall/paper-ui";
import { useIsPhone } from "@kujoforall/paper-ui/hooks/use-media-query";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { applyView, newView, shownProperties, type Property, type Row, type View } from "@kujoforall/paper-ui/lib/database";
import { day, errorMessage, formatCount, localDay, yearOf } from "@/lib/format.ts";
import { Failed } from "@/components/states.tsx";

/* The library as the kit's database (ADR-0017): a table for each status, as
   MyDramaList lists a library, each row with its poster; its filter, sort and columns
   arranged by the reader and kept in this browser. Every property is TMDB's or the
   server's, so all are read-only but the status. A row opens a peek beside the list,
   where status, episode and rating are changed without leaving it. On a phone a table
   scrolls both ways, so there it is one list at a time, a line for each title, under the
   table's own sort and filter (ADR-0020). */

const LABELS = Object.keys(LABEL_COLOURS).concat("Series");

/** The genres in the library, each a coloured option, in alphabetical order. */
function properties(genres: string[]): Property[] {
  return [
    { id: "poster", name: "Poster", type: "image", readOnly: true },
    { id: "title", name: "Title", type: "title", readOnly: true },
    { id: "status", name: "Status", type: "select", required: true, options: STATUSES.map((s) => ({ id: s, name: STATUS_LABELS[s], color: STATUS_COLOR[s] })) },
    { id: "progress", name: "Progress", type: "text", readOnly: true },
    { id: "rating", name: "Rating", type: "select", readOnly: true, options: RATINGS },
    { id: "kind", name: "Kind", type: "select", readOnly: true, options: LABELS.map((l) => ({ id: l, name: l, color: LABEL_COLOURS[l] ?? "gray" })) },
    { id: "genres", name: "Genres", type: "multiSelect", readOnly: true, options: genres.map((g) => ({ id: g, name: g, color: genreColor(g) })) },
    { id: "run", name: "Airing", type: "select", readOnly: true, options: RUNS },
    { id: "episodes", name: "Episodes", type: "number", readOnly: true },
    { id: "year", name: "Year", type: "text", readOnly: true },
    { id: "started", name: "Started", type: "date", readOnly: true },
    { id: "finished", name: "Finished", type: "date", readOnly: true },
    { id: "updated", name: "Updated", type: "date", readOnly: true },
  ];
}

const keyOf = (e: LibraryEntry) => `${e.title.kind}:${e.title.externalId}`;

/** How far along: where you are, how many of how many, and the share done. Blank for a film, which is watched or not. */
function progressText(e: LibraryEntry): string {
  if (e.title.kind === "movie" || e.totalEpisodes === 0) return "";
  const share = `${Math.round((e.watchedEpisodes / e.totalEpisodes) * 100)}%`;
  return `${e.progress === null ? "Not started" : formatProgress(e.progress)} · ${e.watchedEpisodes}/${e.totalEpisodes} · ${share}`;
}

/** Two genres at most, Drama left out when there are others: a row's tags are read at a glance, and the peek lists them all. Filtering by genre sees these two. */
function twoGenres(genres: string[]): string[] {
  const telling = genres.filter((g) => g !== "Drama");
  return (telling.length > 0 ? telling : genres).slice(0, 2);
}

const toRow = (e: LibraryEntry): Row => ({
  id: keyOf(e),
  cover: e.title.posterPath === null ? null : tmdbImage(e.title.posterPath, "w342"),
  values: {
    poster: e.title.posterPath === null ? null : tmdbImage(e.title.posterPath, "w185"),
    title: e.title.name,
    status: e.status,
    progress: progressText(e),
    rating: e.review === null || e.review.rating === null ? null : String(e.review.rating),
    kind: labelFor(e.title),
    genres: twoGenres(e.title.genres),
    run: runOf(e).id,
    episodes: e.title.kind === "tv" && e.totalEpisodes > 0 ? e.totalEpisodes : null,
    year: e.title.releasedOn?.slice(0, 4) ?? null,
    started: e.startedAt === null ? null : localDay(e.startedAt),
    finished: e.finishedAt === null ? null : localDay(e.finishedAt),
    updated: localDay(e.updatedAt),
  },
});

/* What each list is read for, shown first; the rest a press of the columns menu
   away. The status is the list's heading, so its column starts hidden: a title is
   moved from the peek. Each set comes to 940px, so the lists line up and on a laptop
   fit their page, sidebar open, without scrolling sideways. */
const SHOWN: Record<Status, Record<string, number>> = {
  watching: { poster: 88, title: 240, progress: 180, run: 92, genres: 230, kind: 110 },
  planned: { poster: 88, title: 240, genres: 230, kind: 110, run: 92, episodes: 100, year: 80 },
  completed: { poster: 88, title: 240, rating: 90, genres: 230, kind: 110, year: 70, finished: 112 },
  on_hold: { poster: 88, title: 240, progress: 172, genres: 230, kind: 110, updated: 100 },
  dropped: { poster: 88, title: 240, progress: 172, genres: 230, kind: 110, updated: 100 },
};

const defaultViews = (status: Status, props: Property[]) => (): View[] => [
  {
    ...newView("table", props, "table", "All"),
    sort: [{ property: status === "completed" ? "finished" : "updated", direction: "desc" }],
    order: Object.keys(SHOWN[status]),
    hidden: props.map((p) => p.id).filter((id) => !(id in SHOWN[status])),
    widths: SHOWN[status],
  },
];

/** Where a list's arrangement is kept: its table's, and on a phone its lines', by the same key. */
const viewsKey = (status: Status) => `medialogue-library-columns-${status}`;

export function Library({ statuses }: { statuses: Status[] }) {
  useCrumbs([{ label: "Library" }]);
  const toast = useToast();
  const { data: entries, error, reload, setData: setEntries } = useResource((signal) => api.library(undefined, signal), []);
  const rows = useMemo(() => (entries ?? []).map(toRow), [entries]);
  const props = useMemo(() => properties([...new Set((entries ?? []).flatMap((e) => twoGenres(e.title.genres)))].sort()), [entries]);
  // A change made in the peek (or anywhere else) shows in the rows.
  useEffect(() => {
    window.addEventListener(LIBRARY_CHANGED, reload);
    return () => window.removeEventListener(LIBRARY_CHANGED, reload);
  }, [reload]);
  const [peek, setPeek] = useState<string | null>(null);
  const phone = useIsPhone();
  // The list a phone shows, once chosen; until then the first asked for, or the first with anything in it.
  const [picked, setPicked] = useState<Status | null>(null);
  useEffect(() => setPicked(null), [statuses.join()]);

  /** The one edit a row takes: its status. Shown at once (the row moves to its new table), saved, and replaced by what the server keeps. */
  const onRowsChange = (next: Row[]) => {
    for (const row of next) {
      const before = rows.find((r) => r.id === row.id);
      const status = row.values.status as Status | null;
      if (before === undefined || status === null || before.values.status === status) continue;
      const entry = entries!.find((e) => keyOf(e) === row.id)!;
      setEntries((all) => all!.map((e) => (keyOf(e) === row.id ? { ...e, status } : e)));
      api.setEntry(entry.title.kind, entry.title.externalId, status).then(
        (kept) => setEntries((all) => all!.map((e) => (keyOf(e) === row.id ? kept : e))),
        (e: unknown) => {
          setEntries((all) => all!.map((x) => (keyOf(x) === row.id ? entry : x)));
          toast({ tone: "error", message: `${entry.title.name} could not be moved: ${errorMessage(e)}` });
        },
      );
    }
  };
  // Removed from the peek, the title stays open there, to be added back if that was a slip.
  const [opened, setOpened] = useState<LibraryEntry | null>(null);
  const peeked = peek === null ? null : (entries?.find((e) => keyOf(e) === peek) ?? opened);
  const open = (row: Row) => {
    setOpened(entries?.find((e) => keyOf(e) === row.id) ?? null);
    setPeek(row.id);
  };

  if (error !== null && entries === undefined) return <Failed title="Your library could not be loaded" error={error} retry={reload} />;
  // The sidebar's Watching link asks for some; otherwise every status that has something.
  const count = (s: Status) => rows.filter((r) => r.values.status === s).length;
  const shown = (statuses.length > 0 ? STATUSES.filter((s) => statuses.includes(s)) : STATUSES).filter((s) => entries === undefined || count(s) > 0);
  const one = picked !== null && count(picked) > 0 ? picked : (shown[0] ?? STATUSES.find((s) => count(s) > 0) ?? "watching");
  return (
    <Page width="wide">
      <PageHeader title="Library" lead={entries === undefined ? undefined : `${formatCount(entries.length, "title")}, a list for each status.`} />
      {entries !== undefined && entries.length === 0 ? (
        <EmptyState
          icon={LibraryBig}
          title="Nothing in your library yet"
          description="Find a show or film and add it from its page. What you plan to watch, are watching and have finished all live here."
          action={<Button onClick={() => navigate("/catalogue")}>Find something to watch</Button>}
        />
      ) : (
        <>
          {/* Each list a press away, with how many it holds; one with nothing is greyed. On a phone a press shows that list in place of the one open. */}
          <nav aria-label="Lists" className="mb-8 flex flex-wrap gap-1.5">
            {STATUSES.map((s) => (
              <a
                key={s}
                href={statuses.length > 0 && !statuses.includes(s) ? libraryPath([s]) : `#list-${s}`}
                aria-disabled={entries !== undefined && count(s) === 0}
                aria-current={phone && entries !== undefined && s === one ? "true" : undefined}
                onClick={
                  phone
                    ? (e) => {
                        e.preventDefault();
                        setPicked(s);
                      }
                    : undefined
                }
                className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm text-ink-secondary shadow-edge transition-colors hover:bg-tint-hover hover:text-ink aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-[current]:bg-tint-active aria-[current]:font-medium aria-[current]:text-ink"
              >
                <span className="size-2 rounded-full" style={{ backgroundColor: `var(--tag-${STATUS_COLOR[s]}-ink)` }} />
                {STATUS_LABELS[s]}
                <span className="text-ink-tertiary tabular-nums">{entries === undefined ? "…" : count(s)}</span>
              </a>
            ))}
            {statuses.length > 0 && !phone && (
              <Link href="/library" className="px-2.5 py-1 text-sm text-accent-text hover:underline">
                All lists
              </Link>
            )}
          </nav>
          {phone ? (
            entries === undefined ? (
              <Loading label="Loading your library" className="grid gap-3">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-[4.5rem]" />
                ))}
              </Loading>
            ) : (
              <PhoneList key={one} status={one} properties={props} entries={entries.filter((e) => e.status === one)} onOpen={(e) => open(toRow(e))} />
            )
          ) : (
            <div className="grid gap-14">
              {shown.map((s) => (
                <section key={s} id={`list-${s}`} className="scroll-mt-16">
                  <StatusTable status={s} loading={entries === undefined} properties={props} rows={rows.filter((r) => r.values.status === s)} onRowsChange={onRowsChange} onOpenRow={open} />
                </section>
              ))}
            </div>
          )}
          <LibraryPeek entry={peeked} onClose={() => setPeek(null)} onChanged={reload} />
        </>
      )}
    </Page>
  );
}

/** What a phone's line says under the name: what that list is read for, as its table's columns are. */
function lineFacts(e: LibraryEntry): string {
  const episodes = e.title.kind === "tv" && e.totalEpisodes > 0 ? formatCount(e.totalEpisodes, "episode") : null;
  if (e.status === "completed") return [e.finishedAt === null ? null : `Finished ${day(e.finishedAt)}`, episodes].filter(Boolean).join(" · ");
  if (e.status === "planned" || progressText(e) === "") return [yearOf(e.title.releasedOn), episodes, lengthText(e)].filter(Boolean).join(" · ");
  return progressText(e);
}

/**
 * One status's list on a phone: a line for each title, with its poster, its name and
 * what the list is read for, nothing off the side of the screen. A press opens the
 * peek, which has the rest. Above it are the table's search, filter and sort, on the
 * same properties and kept the same way, so a list stays as it was last arranged.
 */
function PhoneList({ status, properties, entries, onOpen }: { status: Status; properties: Property[]; entries: LibraryEntry[]; onOpen: (entry: LibraryEntry) => void }) {
  const [query, setQuery] = useState("");
  const [views, setViews] = useSavedViews(viewsKey(status), defaultViews(status, properties));
  const view = views[0]!;
  const arrange = (change: Partial<View>) => setViews(views.map((v) => (v === view ? { ...v, ...change } : v)));
  const q = query.trim().toLocaleLowerCase();
  // Every genre is searched, not only the two a row carries.
  const matching = q === "" ? entries : entries.filter((e) => [e.title.name, labelFor(e.title), ...e.title.genres].some((w) => w.toLocaleLowerCase().includes(q)));
  const byKey = new Map(matching.map((e) => [keyOf(e), e]));
  const found = applyView(matching.map(toRow), properties, view).map((row) => byKey.get(row.id)!);
  // A poster is nothing to sort or filter by.
  const arranged = properties.filter((p) => p.type !== "image");
  return (
    <div className="grid gap-2">
      <SearchField value={query} onChange={setQuery} placeholder={`Search ${STATUS_LABELS[status].toLocaleLowerCase()}`} aria-label={`Search ${STATUS_LABELS[status]}`} />
      <div className="-mx-2 flex items-center gap-1">
        <SortButton properties={arranged} sorts={view.sort} onChange={(sort) => arrange({ sort })} />
        <FilterButton properties={arranged} filters={view.filter} onChange={(filter) => arrange({ filter })} match={view.match ?? "all"} onMatchChange={(match) => arrange({ match })} />
        <span className="ml-auto px-2 text-sm text-ink-tertiary tabular-nums" aria-live="polite">
          {found.length < entries.length ? `${found.length} of ${entries.length}` : formatCount(entries.length, "title")}
        </span>
      </div>
      {found.length === 0 && (
        <div className="grid justify-items-center gap-3 py-6">
          <p className="text-center text-sm text-ink-secondary">{view.filter.length === 0 ? `Nothing here matches “${query.trim()}”.` : q === "" ? "Nothing here matches your filters." : "Nothing here matches your search and filters."}</p>
          {view.filter.length > 0 && (
            <Button size="sm" onClick={() => arrange({ filter: [] })}>
              Clear filters
            </Button>
          )}
        </div>
      )}
      <ul aria-label={STATUS_LABELS[status]}>
        {found.map((e) => {
          const run = runOf(e);
          const facts = lineFacts(e);
          return (
            <li key={keyOf(e)} className="border-b border-hairline last:border-b-0">
              <button type="button" onClick={() => onOpen(e)} className="flex w-full items-center gap-3 rounded-control py-2.5 text-left active:bg-tint-hover">
                <Poster path={e.title.posterPath} alt="" size="w185" className="w-12 shrink-0" />
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="line-clamp-2 leading-snug font-medium text-ink">{e.title.name}</span>
                  {facts !== "" && <span className="truncate text-sm text-ink-secondary tabular-nums">{facts}</span>}
                  {/* One row of tags, cut at the screen's edge rather than wrapped: the peek lists them all. */}
                  <span className="flex gap-1.5 overflow-hidden">
                    {e.review !== null && e.review.rating !== null && <RatingTag rating={e.review.rating} size="sm" />}
                    {run.id === "airing" && (
                      <Badge size="sm" color={run.color}>
                        {run.name}
                      </Badge>
                    )}
                    <TitleLabel title={e.title} size="sm" />
                    {twoGenres(e.title.genres).map((g) => (
                      <Badge key={g} size="sm" color={genreColor(g)}>
                        {g}
                      </Badge>
                    ))}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The kit's width for a column the view has no width for. */
const widthOf = (view: View, p: Property) => view.widths?.[p.id] ?? (p.type === "title" ? 260 : 180);

/**
 * The kit gives a table's spare room to its title column alone, so on a wide screen a
 * name would sit in half the table. Instead the room is shared by every column but
 * the poster, in proportion to its width; the title, which the kit sizes to what is
 * left, grows by the same share.
 */
function fitted(view: View, properties: Property[], room: number): View {
  const shown = shownProperties(properties, view);
  // Less the table's outer border.
  const spare = room - 2 - shown.reduce((sum, p) => sum + widthOf(view, p), 0);
  const growing = shown.filter((p) => p.type !== "image" && p.type !== "title");
  const base = growing.reduce((sum, p) => sum + widthOf(view, p), 0) + shown.filter((p) => p.type === "title").reduce((sum, p) => sum + widthOf(view, p), 0);
  if (spare <= 0 || base === 0) return view;
  const widths = { ...view.widths };
  for (const p of growing) widths[p.id] = Math.floor(widthOf(view, p) * (1 + spare / base));
  return { ...view, widths };
}

/** How wide an element is drawn, kept current. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** One status's own database: its views kept apart from the other lists'. */
function StatusTable({ status, loading, properties, rows, onRowsChange, onOpenRow }: { status: Status; loading: boolean; properties: Property[]; rows: Row[]; onRowsChange: (rows: Row[]) => void; onOpenRow: (row: Row) => void }) {
  // A new key: the columns chosen for each list replace the ones every list shared.
  const [views, setViews] = useSavedViews(viewsKey(status), defaultViews(status, properties));
  const [ref, room] = useWidth();
  const shown = views.map((v) => (room === 0 ? v : fitted(v, properties, room)));
  /** Keeps the widths the reader set, not the ones stretched to fit this screen: a column left alone keeps its stored width. */
  const keep = (next: View[]) =>
    setViews(
      next.map((v) => {
        const stored = views.find((s) => s.id === v.id);
        const drawn = shown.find((s) => s.id === v.id);
        if (stored === undefined || drawn === undefined || v.widths === undefined) return v;
        const widths = Object.fromEntries(Object.entries(v.widths).map(([id, w]) => [id, w === drawn.widths?.[id] && stored.widths?.[id] !== undefined ? stored.widths[id] : w]));
        return { ...v, widths };
      }),
    );
  return (
    <div ref={ref}>
      <Database
        title={STATUS_LABELS[status]}
        loading={loading}
        properties={properties}
        rows={rows}
        views={shown}
        onRowsChange={onRowsChange}
        onViewsChange={keep}
        onOpenRow={onOpenRow}
        canAdd={false}
      />
    </div>
  );
}
