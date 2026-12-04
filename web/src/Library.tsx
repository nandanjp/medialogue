import { useEffect, useMemo, useState } from "react";
import { LayoutGrid, Rows3, Search as SearchIcon, X } from "lucide-react";
import { api } from "./api.ts";
import { libraryPath, Link, navigate, useCrumbs } from "./routing.ts";
import { STATUSES, STATUS_LABELS, type LibraryEntry, type Status } from "../../src/library/shared.ts";
import { EntryCard } from "@/components/entry-card.tsx";
import { LibraryTable } from "@/components/library-table.tsx";
import { STATUS_COLOR } from "@/components/status-badge.tsx";
import { cn } from "@/lib/utils.ts";
import { AnimatedHeight } from "@/ui/animated-height.tsx";
import { Button } from "@/ui/button.tsx";
import { Tooltip } from "@/ui/tooltip.tsx";

type View = "table" | "posters";
const VIEW_KEY = "medialogue-library-view";

const readView = (): View => {
  try {
    return localStorage.getItem(VIEW_KEY) === "posters" ? "posters" : "table";
  } catch {
    return "table";
  }
};

const keyOf = (e: LibraryEntry) => `${e.title.kind}:${e.title.externalId}`;

export function Library({ statuses }: { statuses: Status[] }) {
  useCrumbs([{ label: "Library" }]);
  const [entries, setEntries] = useState<LibraryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [view, setViewState] = useState<View>(readView);

  const setView = (next: View) => {
    setViewState(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Remembering the view is a convenience.
    }
  };

  // Every entry at once: a library is hundreds of rows at most, and the chips need every count.
  useEffect(() => {
    api.library().then(setEntries, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const replace = (updated: LibraryEntry) => setEntries((all) => all?.map((e) => (keyOf(e) === keyOf(updated) ? updated : e)) ?? null);
  const act = (entry: LibraryEntry, work: () => Promise<LibraryEntry>) => {
    setBusy(keyOf(entry));
    setError(null);
    work()
      .then(replace)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(null));
  };
  const next = (e: LibraryEntry) => act(e, () => api.watchedNext(e.title.kind, e.title.externalId));
  const setStatus = (e: LibraryEntry, status: Status) => act(e, () => api.setEntry(e.title.kind, e.title.externalId, status));

  const all = entries ?? [];
  const words = query.trim().toLocaleLowerCase();
  const shown = useMemo(
    () => all.filter((e) => (statuses.length === 0 || statuses.includes(e.status)) && (words === "" || e.title.name.toLocaleLowerCase().includes(words))),
    [all, statuses, words],
  );
  const narrowed = statuses.length > 0 || words !== "";
  const count = (s: Status) => all.filter((e) => e.status === s).length;
  const toggle = (s: Status) =>
    navigate(libraryPath(statuses.includes(s) ? statuses.filter((x) => x !== s) : STATUSES.filter((x) => x === s || statuses.includes(x))), { replace: true });

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-title text-ink">Library</h1>
        <div role="radiogroup" aria-label="View" className="flex rounded-control bg-tint-hover p-0.5">
          {([["table", "Table", Rows3], ["posters", "Posters", LayoutGrid]] as const).map(([value, label, Icon]) => (
            <Tooltip key={value} content={label} side="bottom">
              <button
                type="button"
                role="radio"
                aria-checked={view === value}
                aria-label={label}
                onClick={() => setView(value)}
                className={cn("flex size-7 items-center justify-center rounded-[3px] transition-colors duration-100", view === value ? "bg-surface-overlay text-ink shadow-xs" : "text-ink-secondary hover:text-ink")}
              >
                <Icon className="size-4" />
              </button>
            </Tooltip>
          ))}
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <label className="relative max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-tertiary" />
          <input
            aria-label="Filter your library by title"
            placeholder="Filter by title"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-8 w-full rounded-control bg-tint-hover pr-2.5 pl-8 text-sm outline-none placeholder:text-ink-tertiary hover:bg-tint-active focus:bg-surface focus:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_3px_var(--accent-tint)]"
          />
        </label>

        {/* Chips, not tabs: several statuses can show at once, and each says how many it holds. */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Show statuses">
          {STATUSES.map((s) => {
            const on = statuses.includes(s);
            const color = STATUS_COLOR[s];
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(s)}
                className={cn(
                  "flex h-6 items-center gap-1.5 rounded-[3px] px-2 text-caption font-medium transition-[opacity,box-shadow,transform,filter] duration-150 ease-out-notion",
                  "hover:-translate-y-0.5 hover:shadow-sm hover:brightness-[1.04] active:translate-y-0 active:scale-95",
                  on ? "shadow-[0_0_0_1.5px_var(--accent)] hover:shadow-[0_0_0_1.5px_var(--accent)]" : statuses.length > 0 && "opacity-45 hover:opacity-100",
                )}
                style={{ backgroundColor: `var(--tag-${color}-bg)`, color: `var(--tag-${color}-ink)` }}
              >
                {STATUS_LABELS[s]}
                <span className="numeric opacity-70">{entries === null ? "" : count(s)}</span>
              </button>
            );
          })}
        </div>

        {entries !== null && (
          <p className="numeric flex min-h-6 flex-wrap items-center gap-x-2 text-sm text-ink-secondary">
            <b className="font-medium text-ink">{narrowed ? `${shown.length} of ${all.length}` : `${all.length} title${all.length === 1 ? "" : "s"}`}</b>
            {narrowed && (
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-6 text-ink-secondary"
                onClick={() => {
                  setQuery("");
                  navigate(libraryPath(), { replace: true });
                }}
              >
                <X />
                Clear filters
              </Button>
            )}
          </p>
        )}
      </div>

      {error !== null && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}

      {entries !== null && (
        <AnimatedHeight className="mt-4">
          {all.length === 0 ? (
            <p className="py-10 text-ink-secondary">
              Nothing here yet. <Link href="/search" className="underline underline-offset-2">Find a show or film</Link> and add it from its page.
            </p>
          ) : view === "table" ? (
            <LibraryTable entries={shown} busy={busy} onStatus={setStatus} onNext={next} empty="Nothing matches those filters." />
          ) : shown.length === 0 ? (
            <p className="py-10 text-ink-secondary">Nothing matches those filters.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-7 pb-2 sm:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5">
              {shown.map((entry) => (
                <li key={keyOf(entry)}>
                  <EntryCard entry={entry} busy={busy === keyOf(entry)} onNext={() => next(entry)} />
                </li>
              ))}
            </ul>
          )}
        </AnimatedHeight>
      )}
    </div>
  );
}
