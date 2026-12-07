import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, CircleDot, Plus, SkipForward, TrendingUp, X } from "lucide-react";
import { api } from "../api.ts";
import type { TitleDetail } from "../../../src/catalog/shared.ts";
import { STATUSES, formatProgress, nextEpisode, type LibraryEntry, type Progress, type Status } from "../../../src/library/shared.ts";
import { StatusBadge } from "@/components/status-badge.tsx";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorState,
  Loading,
  NumberInput,
  ProgressBar,
  Property,
  PropertyList,
  Select,
  SelectMenu,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tooltip,
  useConfirm,
  useToast,
} from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

/** Long enough to step through a few episodes as one change. */
const SAVE_AFTER_MS = 600;
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/* A title's place in the library, as the kit's property rows: its status (or a way
   to add it), and for a show how far through it is, with the next episode a press
   away and any episode set from a popover. The dates are kept by the server. */
export function LibraryPanel({ title }: { title: TitleDetail }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  // A failed fetch is said, not shown as "not in your library": that would offer to add what may be there.
  const { data: entry, error: failed, reload: load, setData: setEntry } = useResource((signal) => api.entry(title.kind, title.externalId, signal), [title.kind, title.externalId]);

  const run = (work: () => Promise<LibraryEntry | null>) => {
    setBusy(true);
    work()
      .then((next) => {
        setEntry(next);
      })
      .catch((e: unknown) => toast({ tone: "error", message: errorMessage(e) }))
      .finally(() => setBusy(false));
  };
  const setStatus = (status: Status) => run(() => api.setEntry(title.kind, title.externalId, status));

  if (failed !== null) return <ErrorState compact title="Your library couldn't be checked" detail={errorMessage(failed)} action={<Button size="sm" onClick={load}>Try again</Button>} />;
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
          {/* Where you are on one line, what to do about it on the next, each with room to press. */}
          <div className="grid w-full gap-3 py-1">
            {tracksEpisodes && entry !== null && (
              // On a narrow screen the words drop under the bar rather than break mid-count ("0 of" / "104").
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1.5 text-sm">
                <ProgressBar size="sm" value={entry.watchedEpisodes} max={entry.totalEpisodes} label="Episodes watched" className="w-28" />
                <span className="whitespace-nowrap tabular-nums text-ink-secondary">
                  {entry.progress === null ? "Not started" : formatProgress(entry.progress)} · {next === null && title.airing ? "caught up, " : ""}
                  {entry.watchedEpisodes} of {entry.totalEpisodes}
                </span>
              </span>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              {offerNext && (
                <Button size="sm" loading={busy} onClick={() => run(() => api.watchedNext(title.kind, title.externalId))}>
                  <SkipForward />
                  Watched {formatProgress(next!)}
                </Button>
              )}
              {tracksEpisodes && entry !== null && (
                <EpisodeStepper title={title} current={entry.progress} onSave={(progress) => run(() => api.setEntry(title.kind, title.externalId, entry.status, progress))} />
              )}
            </div>
          </div>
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

/**
 * Where you are, set in place: the season (for a show of several) and the episode,
 * nudged with − and + or typed, of how many; 0 is not started. Saved a moment after
 * the last change, so stepping through a few episodes is one save; it follows the
 * server when progress moves another way (Watched next).
 */
function EpisodeStepper({ title, current, onSave }: { title: TitleDetail; current: Progress | null; onSave: (p: Progress | null) => void }) {
  const seasons = title.seasons.filter((s) => s.number > 0 && s.episodeCount > 0);
  const first = seasons[0]?.number ?? 1;
  const [season, setSeason] = useState(current?.season ?? first);
  const [episode, setEpisode] = useState<number | undefined>(current?.episode ?? 0);
  useEffect(() => {
    setSeason(current?.season ?? first);
    setEpisode(current?.episode ?? 0);
  }, [current?.season, current?.episode, first]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const save = (s: number, e: number | undefined) => {
    clearTimeout(timer.current);
    if (e === undefined) return;
    timer.current = setTimeout(() => onSave(e === 0 ? null : { season: s, episode: e }), SAVE_AFTER_MS);
  };
  const max = seasons.find((s) => s.number === season)?.episodeCount ?? 1;
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      {seasons.length > 1 && (
        <Select
          value={String(season)}
          onValueChange={(v) => {
            const s = Number(v);
            setSeason(s);
            // A new season starts from its first episode.
            setEpisode(1);
            save(s, 1);
          }}
        >
          <SelectTrigger size="sm" aria-label="Season" className="w-auto gap-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {seasons.map((s) => (
              <SelectItem key={s.number} value={String(s.number)}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <NumberInput
        aria-label={seasons.length > 1 ? `Episode of season ${season}` : "Episode"}
        size="sm"
        steppers
        value={episode}
        min={0}
        max={max}
        // Room for three digits between the steppers, which are larger on a touch screen.
        className="w-36"
        onChange={(e) => {
          setEpisode(e);
          save(season, e);
        }}
      />
      <span className="text-ink-tertiary tabular-nums">of {max}</span>
    </span>
  );
}
