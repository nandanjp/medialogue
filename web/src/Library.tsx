import { useMemo } from "react";
import { LibraryBig } from "lucide-react";
import { api } from "./api.ts";
import { navigate, titlePath, useCrumbs } from "./routing.ts";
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

const DEFAULT_VIEWS = (): View[] => [
  {
    ...newView("table", PROPERTIES, "table", "All"),
    // A list for each status, as MyDramaList keeps one, the latest touched first in each.
    groupBy: "status",
    sort: [{ property: "updated", direction: "desc" }],
    // Status stays a column though the groups say it: its cell is where it is changed.
    hidden: ["started", "finished"],
    // The poster is a thumbnail; the name wants the room; a status, a kind and a year are short.
    widths: { poster: 92, title: 320, status: 140, kind: 130, progress: 190, year: 90, updated: 130 },
  },
];

/** A link to the library for some statuses (the sidebar's Watching) shows them, in every view, until the filter is changed. */
const withStatuses = (views: View[], statuses: Status[]): View[] =>
  statuses.length === 0 ? views : views.map((v) => ({ ...v, match: "any", filter: statuses.map((s) => ({ id: `status-${s}`, property: "status", op: "is", value: s })) }));

export function Library({ statuses }: { statuses: Status[] }) {
  useCrumbs([{ label: "Library" }]);
  const toast = useToast();
  const { data: entries, error, reload, setData: setEntries } = useResource((signal) => api.library(undefined, signal), []);
  const [saved, setSaved] = useSavedViews("medialogue-library-views-v2", DEFAULT_VIEWS);
  const views = useMemo(() => withStatuses(saved, statuses), [saved, statuses]);

  const rows = useMemo(() => (entries ?? []).map(toRow), [entries]);

  /** The one edit a row takes: its status. Shown at once, saved, and replaced by what the server keeps (dates, progress). */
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

  // Changing the views lets go of a status filter that came from the address.
  const onViewsChange = (next: View[]) => {
    setSaved(next);
    if (statuses.length > 0) navigate("/library", { replace: true });
  };

  if (error !== null && entries === undefined) return <Failed title="Your library could not be loaded" error={error} retry={reload} />;
  return (
    <Page>
      <PageHeader title="Library" lead={entries === undefined ? undefined : `${formatCount(entries.length, "title")}, a list for each status.`} />
      {entries !== undefined && entries.length === 0 ? (
        <EmptyState
          icon={LibraryBig}
          title="Nothing in your library yet"
          description="Find a show or film and add it from its page. What you plan to watch, are watching and have finished all live here."
          action={<Button onClick={() => navigate("/catalogue")}>Find something to watch</Button>}
        />
      ) : (
        // Its own loading shape, the views' tabs and a table, until the library is in.
        <Database
          loading={entries === undefined}
          properties={PROPERTIES}
          rows={rows}
          views={views}
          onRowsChange={onRowsChange}
          onViewsChange={onViewsChange}
          onOpenRow={(row) => {
            const entry = entries?.find((e) => keyOf(e) === row.id);
            if (entry) navigate(titlePath(entry.title.kind, entry.title.externalId));
          }}
          canAdd={false}
        />
      )}
    </Page>
  );
}
