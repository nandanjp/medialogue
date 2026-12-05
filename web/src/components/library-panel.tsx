import { useCallback, useEffect, useState } from "react";
import { CalendarDays, ChevronDown, CircleDot, Pencil, Plus, SkipForward, TrendingUp, X } from "lucide-react";
import { api } from "../api.ts";
import type { TitleDetail } from "../../../src/catalog/shared.ts";
import { STATUSES, STATUS_LABELS, formatProgress, nextEpisode, type LibraryEntry, type Progress, type Status } from "../../../src/library/shared.ts";
import { StatusBadge } from "@/components/status-badge.tsx";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorState,
  Field,
  Loading,
  NumberInput,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ProgressBar,
  Property,
  PropertyList,
  SelectMenu,
  Skeleton,
  Tooltip,
  useConfirm,
  useToast,
} from "@kujoforall/paper-ui";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/* A title's place in the library, as the kit's property rows: its status (or a way
   to add it), and for a show how far through it is, with the next episode a press
   away and any episode set from a popover. The dates are kept by the server. */
export function LibraryPanel({ title }: { title: TitleDetail }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [entry, setEntry] = useState<LibraryEntry | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [setting, setSetting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  // A failed fetch is said, not shown as "not in your library": that would offer to add what may be there.
  const load = useCallback(() => {
    setFailed(null);
    setEntry(undefined);
    api.entry(title.kind, title.externalId).then(setEntry, (e: unknown) => setFailed(e instanceof Error ? e.message : String(e)));
  }, [title.kind, title.externalId]);
  useEffect(load, [load]);

  const run = (work: () => Promise<LibraryEntry | null>) => {
    setBusy(true);
    work()
      .then((next) => {
        setEntry(next);
        setSetting(false);
      })
      .catch((e: unknown) => toast({ tone: "error", message: e instanceof Error ? e.message : String(e) }))
      .finally(() => setBusy(false));
  };
  const setStatus = (status: Status) => run(() => api.setEntry(title.kind, title.externalId, status));

  if (failed !== null) return <ErrorState compact title="Your library couldn't be checked" detail={failed} action={<Button size="sm" onClick={load}>Try again</Button>} />;
  // Until the entry is known, its rows' shape: a button that changes its mind is worse than a pause.
  if (entry === undefined)
    return (
      <Loading label="Loading your library" className="grid gap-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-7 w-80" />
      </Loading>
    );

  const isShow = title.kind === "tv";
  const tracksEpisodes = isShow && entry !== null && entry.status !== "planned" && entry.status !== "completed";
  const next = nextEpisode(title.seasons, entry?.progress ?? null);
  const offerNext = isShow && next !== null && (entry === null || tracksEpisodes || entry.status === "planned");

  return (
    <PropertyList aria-label="In your library">
      <Property icon={CircleDot} label="Status">
        {entry === null ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="primary" size="sm" loading={busy}>
                <Plus />
                Add to library
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {STATUSES.map((s) => (
                <DropdownMenuItem key={s} onSelect={() => setStatus(s)}>
                  <StatusBadge status={s} />
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <>
            <SelectMenu label="Status" value={entry.status} options={STATUSES} onChange={setStatus} render={(s) => <StatusBadge status={s} />} disabled={busy} />
            <Tooltip content="Remove from library">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Remove from library"
                className="text-ink-tertiary"
                onClick={async () => {
                  const yes = await confirm({ title: `Remove ${title.name} from your library?`, description: "Its status, progress and dates go. Your reviews of it stay.", confirmLabel: "Remove", danger: true });
                  if (yes) run(() => api.removeEntry(title.kind, title.externalId).then(() => null));
                }}
              >
                <X />
              </Button>
            </Tooltip>
          </>
        )}
      </Property>

      {(tracksEpisodes || offerNext) && (
        <Property icon={TrendingUp} label="Progress">
          {tracksEpisodes && entry !== null && (
            <span className="flex items-center gap-2 px-1.5 text-sm">
              <ProgressBar size="sm" value={entry.watchedEpisodes} max={entry.totalEpisodes} label="Episodes watched" className="w-24" />
              <span className="tabular-nums text-ink-secondary">
                {entry.progress === null ? "Not started" : formatProgress(entry.progress)} · {next === null && title.airing ? "caught up, " : ""}
                {entry.watchedEpisodes} of {entry.totalEpisodes}
              </span>
            </span>
          )}
          {offerNext && (
            <Button size="sm" loading={busy} onClick={() => run(() => api.watchedNext(title.kind, title.externalId))}>
              <SkipForward />
              Watched {formatProgress(next!)}
            </Button>
          )}
          {tracksEpisodes && entry !== null && (
            <Popover open={setting} onOpenChange={setSetting}>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" className="text-ink-secondary">
                  <Pencil />
                  Set episode
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-72">
                <EpisodePicker title={title} current={entry.progress} busy={busy} onSave={(progress) => run(() => api.setEntry(title.kind, title.externalId, entry.status, progress))} />
              </PopoverContent>
            </Popover>
          )}
        </Property>
      )}

      {entry !== null && (entry.startedAt !== null || entry.finishedAt !== null) && (
        <Property icon={CalendarDays} label="Watched">
          <span className="px-1.5 text-sm text-ink-secondary">
            {[entry.startedAt !== null && `Started ${day(entry.startedAt)}`, entry.finishedAt !== null && `finished ${day(entry.finishedAt)}`].filter(Boolean).join(" · ")}
          </span>
        </Property>
      )}
    </PropertyList>
  );
}

/** Where you are, set by hand: a season and an episode of it, or not started. */
function EpisodePicker({ title, current, busy, onSave }: { title: TitleDetail; current: Progress | null; busy: boolean; onSave: (p: Progress | null) => void }) {
  const seasons = title.seasons.filter((s) => s.number > 0 && s.episodeCount > 0);
  const [season, setSeason] = useState(current?.season ?? seasons[0]?.number ?? 1);
  const [episode, setEpisode] = useState<number | undefined>(current?.episode ?? 1);
  const max = seasons.find((s) => s.number === season)?.episodeCount ?? 1;
  const valid = episode !== undefined && Number.isInteger(episode) && episode >= 1 && episode <= max;
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ season, episode });
      }}
    >
      <Field label="Season">
        <SelectMenu
          label="Season"
          value={String(season)}
          options={seasons.map((s) => String(s.number))}
          onChange={(s) => {
            setSeason(Number(s));
            setEpisode(1);
          }}
          render={(n) => {
            const s = seasons.find((x) => String(x.number) === n);
            return `${s?.name ?? `Season ${n}`} · ${s?.episodeCount ?? 0} episodes`;
          }}
        />
      </Field>
      <Field label={`Episode, of ${max}`} error={valid ? undefined : `From 1 to ${max}.`}>
        <NumberInput live value={episode} onChange={setEpisode} min={1} max={max} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={!valid} loading={busy}>
          Save
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => onSave(null)}>
          Not started
        </Button>
      </div>
    </form>
  );
}
