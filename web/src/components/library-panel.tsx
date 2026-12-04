import { useEffect, useState } from "react";
import { Pencil, SkipForward } from "lucide-react";
import { api } from "../api.ts";
import type { TitleDetail } from "../../../src/catalog/shared.ts";
import { formatProgress, nextEpisode, type LibraryEntry, type Progress, type Status } from "../../../src/library/shared.ts";
import { ProgressBar } from "@/components/progress-bar.tsx";
import { StatusMenu } from "@/components/status-menu.tsx";
import { Button } from "@/ui/button.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/dropdown-menu.tsx";
import { Input } from "@/ui/input.tsx";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** A title's place in the library: its status, and for a show how far through it is. */
export function LibraryPanel({ title }: { title: TitleDetail }) {
  const [entry, setEntry] = useState<LibraryEntry | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    api.entry(title.kind, title.externalId).then(setEntry, () => setEntry(null));
  }, [title.kind, title.externalId]);

  const run = (work: () => Promise<LibraryEntry | null>) => {
    setBusy(true);
    setError(null);
    work()
      .then((next) => {
        setEntry(next);
        setEditing(false);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  // Until the entry is known, nothing: a button that changes its mind is worse than a pause.
  if (entry === undefined) return <div className="h-8" />;

  const tracksEpisodes = title.kind === "tv" && entry !== null && entry.status !== "planned" && entry.status !== "completed";
  const next = nextEpisode(title.seasons, entry?.progress ?? null);

  return (
    <section aria-label="In your library" className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusMenu
          status={entry?.status ?? null}
          busy={busy}
          onChange={(status: Status) => run(() => api.setEntry(title.kind, title.externalId, status))}
          onRemove={() => run(() => api.removeEntry(title.kind, title.externalId).then(() => null))}
        />
        {title.kind === "tv" && (entry === null || tracksEpisodes || entry.status === "planned") && next !== null && (
          <Button onClick={() => run(() => api.watchedNext(title.kind, title.externalId))} disabled={busy}>
            <SkipForward />
            Watched {formatProgress(next)}
          </Button>
        )}
      </div>

      {tracksEpisodes && entry !== null && (
        <div className="mt-4 max-w-md">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium text-ink">{entry.progress === null ? "Not started" : `Up to ${formatProgress(entry.progress)}`}</span>
            <span className="numeric text-ink-secondary">
              {next === null && title.airing ? "Caught up · " : ""}
              {entry.watchedEpisodes} of {entry.totalEpisodes}
            </span>
          </div>
          <ProgressBar value={entry.watchedEpisodes} max={entry.totalEpisodes} className="mt-2" />
          {editing ? (
            <ProgressEditor
              title={title}
              current={entry.progress}
              busy={busy}
              onCancel={() => setEditing(false)}
              onSave={(progress) => run(() => api.setEntry(title.kind, title.externalId, entry.status, progress))}
            />
          ) : (
            <Button variant="ghost" size="sm" className="mt-2 -ml-2 text-ink-secondary" onClick={() => setEditing(true)}>
              <Pencil />
              Set episode
            </Button>
          )}
        </div>
      )}

      {entry !== null && (entry.startedAt !== null || entry.finishedAt !== null) && (
        <p className="mt-3 text-caption text-ink-tertiary">
          {[entry.startedAt !== null && `Started ${day(entry.startedAt)}`, entry.finishedAt !== null && `finished ${day(entry.finishedAt)}`].filter(Boolean).join(" · ")}
        </p>
      )}

      {error !== null && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function ProgressEditor({ title, current, busy, onSave, onCancel }: { title: TitleDetail; current: Progress | null; busy: boolean; onSave: (p: Progress | null) => void; onCancel: () => void }) {
  const seasons = title.seasons.filter((s) => s.number > 0 && s.episodeCount > 0);
  const [season, setSeason] = useState(current?.season ?? seasons[0]?.number ?? 1);
  const [episode, setEpisode] = useState(String(current?.episode ?? 1));
  const max = seasons.find((s) => s.number === season)?.episodeCount ?? 1;
  const n = Number(episode);
  const valid = Number.isInteger(n) && n >= 1 && n <= max;

  return (
    <form
      className="mt-3 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ season, episode: n });
      }}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" type="button">Season {season}</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {seasons.map((s) => (
            <DropdownMenuItem key={s.number} onSelect={() => setSeason(s.number)}>
              {s.name} <span className="ml-auto pl-4 text-caption text-ink-tertiary">{s.episodeCount}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <label className="flex items-center gap-1.5 text-sm text-ink-secondary">
        Episode
        <Input type="number" inputMode="numeric" min={1} max={max} value={episode} onChange={(e) => setEpisode(e.target.value)} aria-invalid={!valid} className="h-7 w-16" />
        <span className="numeric text-caption">of {max}</span>
      </label>
      <Button size="sm" variant="primary" type="submit" disabled={!valid || busy}>
        Save
      </Button>
      <Button size="sm" variant="ghost" type="button" onClick={() => onSave(null)} disabled={busy}>
        Not started
      </Button>
      <Button size="sm" variant="ghost" type="button" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}
