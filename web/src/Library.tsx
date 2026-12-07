import { useMemo } from "react";
import { LibraryBig } from "lucide-react";
import { api } from "./api.ts";
import { libraryPath, Link, navigate, titlePath, useCrumbs } from "./routing.ts";
import { STATUSES, STATUS_LABELS, formatProgress, type LibraryEntry, type Status } from "../../src/library/shared.ts";
import { labelFor, tmdbImage } from "../../src/catalog/shared.ts";
import { STATUS_COLOR } from "@/components/status-badge.tsx";
import { LABEL_COLOURS } from "@/components/title-label.tsx";
import { useSavedViews } from "@/lib/saved-views.ts";
import { Button, Database, EmptyState, Page, PageHeader, useToast } from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { newView, type Property, type Row, type View } from "@kujoforall/paper-ui/lib/database";
import { errorMessage, formatCount } from "@/lib/format.ts";
import { Failed } from "@/components/states.tsx";

/* The library as the kit's database (ADR-0017): one table, grouped by status as
   MyDramaList lists one, each row with its poster; its filter, sort and columns
   arranged by the reader and kept in this browser (a new key: the old board and
   posters views are gone). Everything about a title is TMDB's or the server's, so every
   property is read-only but the status; changing that, in a cell or by dragging a
   card to another column, saves it. A row opens the title's page, where progress
   is kept. */

const LABELS = Object.keys(LABEL_COLOURS).concat("Series");

const PROPERTIES: Property[] = [
  { id: "poster", name: "Poster", type: "image", readOnly: true },
  { id: "title", name: "Title", type: "title", readOnly: true },
  { id: "status", name: "Status", type: "select", required: true, options: STATUSES.map((s) => ({ id: s, name: STATUS_LABELS[s], color: STATUS_COLOR[s] })) },
  { id: "kind", name: "Kind", type: "select", readOnly: true, options: LABELS.map((l) => ({ id: l, name: l, color: LABEL_COLOURS[l] ?? "gray" })) },
  { id: "progress", name: "Progress", type: "text", readOnly: true },
  { id: "year", name: "Year", type: "text", readOnly: true },
  { id: "started", name: "Started", type: "date", readOnly: true },
  { id: "finished", name: "Finished", type: "date", readOnly: true },
  { id: "updated", name: "Updated", type: "date", readOnly: true },
];

const keyOf = (e: LibraryEntry) => `${e.title.kind}:${e.title.externalId}`;

/** How far along, in words: a film is watched or not; a show is where you are of how many. */
function progressText(e: LibraryEntry): string {
  if (e.title.kind === "movie") return e.status === "completed" ? "Watched" : "Film";
  if (e.progress === null) return e.totalEpisodes > 0 ? `${e.totalEpisodes} episodes` : "";
  return `${formatProgress(e.progress)} · ${e.watchedEpisodes} of ${e.totalEpisodes}`;
}

const toRow = (e: LibraryEntry): Row => ({
  id: keyOf(e),
  cover: e.title.posterPath === null ? null : tmdbImage(e.title.posterPath, "w342"),
  values: {
    poster: e.title.posterPath === null ? null : tmdbImage(e.title.posterPath, "w185"),
    title: e.title.name,
    status: e.status,
    kind: labelFor(e.title),
    progress: progressText(e),
    year: e.title.releasedOn?.slice(0, 4) ?? null,
    started: e.startedAt?.slice(0, 10) ?? null,
    finished: e.finishedAt?.slice(0, 10) ?? null,
    updated: e.updatedAt.slice(0, 10),
  },
});

/* A table for each status, as MyDramaList lists a library: each its own database,
   with its own search, filter, sort and columns, kept per status in this browser. */
const DEFAULT_VIEWS = (): View[] => [
  {
    ...newView("table", PROPERTIES, "table", "All"),
    sort: [{ property: "updated", direction: "desc" }],
    // The table says the status; the cell stays, where a title is moved to another.
    hidden: ["started", "finished"],
    // The poster a thumbnail; the name wants the room; a status, a kind and a year are short.
    // Together under 940px, so on a laptop the table fits its page without scrolling sideways; the title takes any room left.
    widths: { poster: 88, title: 240, status: 130, kind: 120, progress: 160, year: 80, updated: 120 },
  },
];

export function Library({ statuses }: { statuses: Status[] }) {
  useCrumbs([{ label: "Library" }]);
  const toast = useToast();
  const { data: entries, error, reload, setData: setEntries } = useResource((signal) => api.library(undefined, signal), []);
  const rows = useMemo(() => (entries ?? []).map(toRow), [entries]);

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
  const open = (row: Row) => {
    const entry = entries?.find((e) => keyOf(e) === row.id);
    if (entry) navigate(titlePath(entry.title.kind, entry.title.externalId));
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
                <StatusTable status={s} loading={entries === undefined} rows={rows.filter((r) => r.values.status === s)} onRowsChange={onRowsChange} onOpenRow={open} />
              </section>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}

/** One status's own database: its views kept apart from the other lists'. */
function StatusTable({ status, loading, rows, onRowsChange, onOpenRow }: { status: Status; loading: boolean; rows: Row[]; onRowsChange: (rows: Row[]) => void; onOpenRow: (row: Row) => void }) {
  const [views, setViews] = useSavedViews(`medialogue-library-table-${status}`, DEFAULT_VIEWS);
  return (
    <Database
      title={STATUS_LABELS[status]}
      loading={loading}
      properties={PROPERTIES}
      rows={rows}
      views={views}
      onRowsChange={onRowsChange}
      onViewsChange={setViews}
      onOpenRow={onOpenRow}
      canAdd={false}
    />
  );
}
