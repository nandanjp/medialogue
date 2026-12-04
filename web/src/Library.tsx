import { useEffect, useState } from "react";
import { api } from "./api.ts";
import { libraryPath, Link, navigate, useCrumbs } from "./routing.ts";
import { STATUSES, STATUS_LABELS, type LibraryEntry, type Status } from "../../src/library/shared.ts";
import { EntryCard } from "@/components/entry-card.tsx";
import { Segmented } from "@/ui/segmented.tsx";

const EMPTY: Record<Status, string> = {
  watching: "Nothing on the go. Find something and press “Watched” on its first episode.",
  planned: "Nothing planned yet. Add a title as “Plan to watch” from its page.",
  completed: "Nothing finished yet.",
  on_hold: "Nothing on hold.",
  dropped: "Nothing dropped.",
};

export function Library({ status }: { status: Status }) {
  useCrumbs([{ label: "Library" }]);
  const [entries, setEntries] = useState<LibraryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Every entry at once: a library is hundreds of rows at most, and the tabs need every count.
  useEffect(() => {
    api.library().then(setEntries, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const next = (entry: LibraryEntry) => {
    const key = `${entry.title.kind}:${entry.title.externalId}`;
    setBusy(key);
    api
      .watchedNext(entry.title.kind, entry.title.externalId)
      .then((updated) => setEntries((all) => all?.map((e) => (`${e.title.kind}:${e.title.externalId}` === key ? updated : e)) ?? null))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(null));
  };

  const shown = entries?.filter((e) => e.status === status) ?? [];
  const count = (s: Status) => entries?.filter((e) => e.status === s).length ?? 0;

  return (
    <div>
      <h1 className="text-title text-ink">Library</h1>
      <div className="-mx-1 mt-6 overflow-x-auto px-1 pb-1">
        <Segmented
          label="Status"
          value={status}
          onChange={(s) => navigate(libraryPath(s), { replace: true })}
          options={STATUSES.map((s) => ({ value: s, label: entries === null ? STATUS_LABELS[s] : `${STATUS_LABELS[s]} ${count(s)}` }))}
          className="w-max min-w-full"
        />
      </div>

      {error !== null && (
        <p role="alert" className="mt-6 text-sm text-danger">
          {error}
        </p>
      )}

      {entries !== null && shown.length === 0 && (
        <p className="mt-10 text-ink-secondary">
          {EMPTY[status]} <Link href="/search" className="underline underline-offset-2">Search</Link>
        </p>
      )}

      {shown.length > 0 && (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5">
          {shown.map((entry) => (
            <li key={`${entry.title.kind}:${entry.title.externalId}`}>
              <EntryCard entry={entry} busy={busy === `${entry.title.kind}:${entry.title.externalId}`} onNext={() => next(entry)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
