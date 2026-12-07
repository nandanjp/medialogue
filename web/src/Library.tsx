import { useEffect, useMemo, useState } from "react";
import { LibraryBig } from "lucide-react";
import { api } from "./api.ts";
import { libraryPath, Link, navigate, useCrumbs } from "./routing.ts";
import { STATUSES, STATUS_LABELS, formatProgress, type LibraryEntry, type Status } from "../../src/library/shared.ts";
import { labelFor, tmdbImage } from "../../src/catalog/shared.ts";
import { STATUS_COLOR } from "@/components/status-badge.tsx";
import { LABEL_COLOURS } from "@/components/title-label.tsx";
import { LibraryPeek } from "@/components/library-peek.tsx";
import { LIBRARY_CHANGED } from "@/lib/library-events.ts";
import { genreColor, RATINGS, RUNS, runOf } from "@/lib/library-facts.ts";
import { useSavedViews } from "@/lib/saved-views.ts";
import { Button, Database, EmptyState, Page, PageHeader, useToast } from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { newView, shownProperties, type Property, type Row, type View } from "@kujoforall/paper-ui/lib/database";
import { errorMessage, formatCount } from "@/lib/format.ts";
import { Failed } from "@/components/states.tsx";

/* The library as the kit's database (ADR-0017): a table for each status, as
   MyDramaList lists a library, each row with its poster; its filter, sort and columns
   arranged by the reader and kept in this browser. Every property is TMDB's or the
   server's, so all are read-only but the status. A row opens a peek beside the list,
   where status, episode and rating are changed without leaving it. */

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
    started: e.startedAt?.slice(0, 10) ?? null,
    finished: e.finishedAt?.slice(0, 10) ?? null,
    updated: e.updatedAt.slice(0, 10),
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
          {/* Each list a press away, with how many it holds; one with nothing is greyed. */}
          <nav aria-label="Lists" className="mb-8 flex flex-wrap gap-1.5">
            {STATUSES.map((s) => (
              <a
                key={s}
                href={statuses.length > 0 && !statuses.includes(s) ? libraryPath([s]) : `#list-${s}`}
                aria-disabled={entries !== undefined && count(s) === 0}
                className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm text-ink-secondary shadow-edge transition-colors hover:bg-tint-hover hover:text-ink aria-disabled:pointer-events-none aria-disabled:opacity-50"
              >
                <span className="size-2 rounded-full" style={{ backgroundColor: `var(--tag-${STATUS_COLOR[s]}-ink)` }} />
                {STATUS_LABELS[s]}
                <span className="text-ink-tertiary tabular-nums">{entries === undefined ? "…" : count(s)}</span>
              </a>
            ))}
            {statuses.length > 0 && (
              <Link href="/library" className="px-2.5 py-1 text-sm text-accent-text hover:underline">
                All lists
              </Link>
            )}
          </nav>
          <div className="grid gap-14">
            {shown.map((s) => (
              <section key={s} id={`list-${s}`} className="scroll-mt-16">
                <StatusTable status={s} loading={entries === undefined} properties={props} rows={rows.filter((r) => r.values.status === s)} onRowsChange={onRowsChange} onOpenRow={open} />
              </section>
            ))}
          </div>
          <LibraryPeek entry={peeked} onClose={() => setPeek(null)} onChanged={reload} />
        </>
      )}
    </Page>
  );
}

/** One status's own database: its views kept apart from the other lists'. */
function StatusTable({ status, loading, properties, rows, onRowsChange, onOpenRow }: { status: Status; loading: boolean; properties: Property[]; rows: Row[]; onRowsChange: (rows: Row[]) => void; onOpenRow: (row: Row) => void }) {
  // A new key: the columns chosen for each list replace the ones every list shared.
  const [views, setViews] = useSavedViews(`medialogue-library-columns-${status}`, defaultViews(status, properties));
  const [viewId, setViewId] = useState(views[0]!.id);
  const view = views.find((v) => v.id === viewId) ?? views[0]!;
  // The kit gives the title every spare pixel; held to its columns' widths, the table keeps a name its own width and grows as columns are shown.
  const width = shownProperties(properties, view).reduce((sum, p) => sum + (view.widths?.[p.id] ?? (p.type === "title" ? 260 : 180)), 0);
  return (
    // Plus the table's outer border, so a cap never makes it scroll sideways.
    <div style={{ maxWidth: width + 2 }}>
      <Database
        title={STATUS_LABELS[status]}
        loading={loading}
        properties={properties}
        rows={rows}
        views={views}
        view={view.id}
        onViewChange={setViewId}
        onRowsChange={onRowsChange}
        onViewsChange={setViews}
        onOpenRow={onOpenRow}
        canAdd={false}
      />
    </div>
  );
}
