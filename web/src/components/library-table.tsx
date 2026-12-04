import { Fragment, useMemo, type ReactNode } from "react";
import { SkipForward } from "lucide-react";
import { formatProgress, STATUSES, type LibraryEntry, type Status } from "../../../src/library/shared.ts";
import { navigate, titlePath } from "../routing.ts";
import { Poster } from "@/components/poster.tsx";
import { ProgressBar } from "@/components/progress-bar.tsx";
import { SortTh, useSorted } from "@/components/sort.tsx";
import { StatusBadge } from "@/components/status-badge.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { cn } from "@/lib/utils.ts";
import { Button } from "@/ui/button.tsx";
import { SelectMenu } from "@/ui/select-menu.tsx";
import { ClickableRow, Table, Td, Th } from "@/ui/table.tsx";

type SortKey = "title" | "status" | "progress" | "year" | "started" | "finished" | "updated";

const share = (e: LibraryEntry) => (e.totalEpisodes === 0 ? (e.status === "completed" ? 1 : 0) : e.watchedEpisodes / e.totalEpisodes);
const time = (iso: string | null) => (iso === null ? null : Date.parse(iso));

/** What each column sorts by. */
const VALUE: Record<SortKey, (e: LibraryEntry) => string | number | null> = {
  title: (e) => e.title.name.toLocaleLowerCase(),
  status: (e) => STATUSES.indexOf(e.status),
  progress: share,
  year: (e) => (e.title.releasedOn === null ? null : Number(e.title.releasedOn.slice(0, 4))),
  started: (e) => time(e.startedAt),
  finished: (e) => time(e.finishedAt),
  updated: (e) => time(e.updatedAt),
};

const day = (iso: string | null) => (iso === null ? "" : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }));

function ProgressCell({ entry, busy, onNext }: { entry: LibraryEntry; busy: boolean; onNext: () => void }) {
  if (entry.title.kind === "movie") return <span className="text-ink-tertiary">{entry.status === "completed" ? "Watched" : "Film"}</span>;
  if (entry.status === "planned" || entry.totalEpisodes === 0) return <span className="numeric text-ink-tertiary">{entry.totalEpisodes > 0 ? `${entry.totalEpisodes} eps` : ""}</span>;
  const canStep = entry.status === "watching" && entry.watchedEpisodes < entry.totalEpisodes;
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-28 flex-1">
        <div className="numeric flex justify-between gap-2 text-caption text-ink-secondary">
          <span>{entry.progress === null ? "Not started" : formatProgress(entry.progress)}</span>
          <span>
            {entry.watchedEpisodes}/{entry.totalEpisodes}
          </span>
        </div>
        <ProgressBar value={entry.watchedEpisodes} max={entry.totalEpisodes} className="mt-1.5" />
      </div>
      {canStep && (
        <Button variant="ghost" size="icon-sm" aria-label={`Watched the next episode of ${entry.title.name}`} title="Watched the next episode" onClick={onNext} disabled={busy} className="text-ink-secondary">
          <SkipForward />
        </Button>
      )}
    </div>
  );
}

/**
 * The library as a database table: sortable columns, status edited in place,
 * and, when more than one status is showing, rows grouped under status headings.
 * Columns give way to the table's own width, not the window's.
 */
export function LibraryTable({
  entries,
  busy,
  onStatus,
  onNext,
  empty,
}: {
  entries: LibraryEntry[];
  busy: string | null;
  onStatus: (entry: LibraryEntry, status: Status) => void;
  onNext: (entry: LibraryEntry) => void;
  empty: ReactNode;
}) {
  const { sorted, sort, setSort } = useSorted<LibraryEntry, SortKey>(entries, VALUE, { key: "updated", dir: "desc" });
  const groups = useMemo(() => {
    const present = STATUSES.filter((s) => entries.some((e) => e.status === s));
    // Grouping by status says nothing when sorting by it, or when only one is shown.
    if (present.length < 2 || sort.key === "status") return [{ status: null as Status | null, rows: sorted }];
    return present.map((status) => ({ status: status as Status | null, rows: sorted.filter((e) => e.status === status) }));
  }, [entries, sorted, sort.key]);

  if (entries.length === 0) return <p className="py-10 text-ink-secondary">{empty}</p>;

  const columns = 8;
  const key = (e: LibraryEntry) => `${e.title.kind}:${e.title.externalId}`;

  return (
    <div className="@container">
      <Table>
        <thead>
          <tr>
            <Th className="w-px" aria-label="Poster" />
            <SortTh label="Title" k="title" first="asc" sort={sort} onSort={setSort} className="w-full" />
            <SortTh label="Status" k="status" first="asc" sort={sort} onSort={setSort} />
            <SortTh label="Progress" k="progress" sort={sort} onSort={setSort} className="@max-xl:hidden" />
            <SortTh label="Year" k="year" sort={sort} onSort={setSort} className="@max-2xl:hidden" />
            <SortTh label="Started" k="started" sort={sort} onSort={setSort} className="@max-4xl:hidden" />
            <SortTh label="Finished" k="finished" sort={sort} onSort={setSort} className="@max-4xl:hidden" />
            <SortTh label="Updated" k="updated" sort={sort} onSort={setSort} className="@max-3xl:hidden" />
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <Fragment key={group.status ?? "all"}>
              {group.status !== null && (
                <tr>
                  <td colSpan={columns} className="border border-hairline-strong bg-surface-sunken/60 px-[9px] pt-4 pb-1.5">
                    <span className="flex items-center gap-2 text-caption font-medium text-ink-secondary">
                      <StatusBadge status={group.status} />
                      <span className="numeric">{group.rows.length}</span>
                    </span>
                  </td>
                </tr>
              )}
              {group.rows.map((e) => (
                <ClickableRow key={key(e)} onOpen={() => navigate(titlePath(e.title.kind, e.title.externalId))}>
                  <Td className="w-px min-w-0 p-1.5">
                    <Poster path={e.title.posterPath} alt="" size="w185" className="w-9 rounded-[3px]" />
                  </Td>
                  <Td className="min-w-48">
                    <p className="font-medium text-ink">{e.title.name}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-caption text-ink-secondary">
                      <TitleLabel title={e.title} size="sm" />
                      <span className="numeric @2xl:hidden">{e.title.releasedOn?.slice(0, 4)}</span>
                      {/* On a narrow table the progress column is gone; say where they are here. */}
                      {e.title.kind === "tv" && e.progress !== null && e.status !== "completed" && (
                        <span className="numeric @xl:hidden">· {formatProgress(e.progress)} of {e.totalEpisodes}</span>
                      )}
                    </p>
                  </Td>
                  <Td className="min-w-0 py-[5px] whitespace-nowrap">
                    <SelectMenu
                      label={`Status of ${e.title.name}`}
                      value={e.status}
                      options={STATUSES}
                      render={(s) => <StatusBadge status={s} />}
                      onChange={(s) => onStatus(e, s)}
                      className="-mx-1.5"
                    />
                  </Td>
                  <Td className="min-w-48 @max-xl:hidden">
                    <ProgressCell entry={e} busy={busy === key(e)} onNext={() => onNext(e)} />
                  </Td>
                  <Td className="numeric min-w-0 text-ink-secondary @max-2xl:hidden">{e.title.releasedOn?.slice(0, 4)}</Td>
                  <Td className="numeric min-w-0 whitespace-nowrap text-ink-secondary @max-4xl:hidden">{day(e.startedAt)}</Td>
                  <Td className="numeric min-w-0 whitespace-nowrap text-ink-secondary @max-4xl:hidden">{day(e.finishedAt)}</Td>
                  <Td className="numeric min-w-0 whitespace-nowrap text-ink-tertiary @max-3xl:hidden">{day(e.updatedAt)}</Td>
                </ClickableRow>
              ))}
            </Fragment>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

