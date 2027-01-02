import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, CircleDot, Plus, SkipForward, Trash2, TrendingUp } from "lucide-react";
import { api } from "../api.ts";
import type { TitleDetail } from "../../../src/catalog/shared.ts";
import { STATUSES, STATUS_LABELS, finishOn, formatProgress, nextEpisode, type LibraryEntry, type Progress, type Status } from "../../../src/library/shared.ts";
import { CompleteDialog } from "@/components/complete-dialog.tsx";
import { STATUS_COLOR, StatusBadge } from "@/components/status-badge.tsx";
import {
  Button,
  DatePicker,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ErrorState,
  Loading,
  NumberInput,
  ProgressBar,
  Property,
  PropertyList,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  useConfirm,
  useToast,
} from "@kujoforall/paper-ui";
import { day, errorMessage, localDay } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { today } from "@kujoforall/paper-ui/lib/dates";

/** Long enough to step through a few episodes as one change. */
const SAVE_AFTER_MS = 600;

/* A title's place in the library, as the kit's property rows: its status (or a way
   to add it), and for a show how far through it is, with the next episode a press
   away and any episode set from a popover. The server keeps the dates; the finish can
   be corrected, for what was watched before it was added here. Completing asks first,
   in a dialog that also takes a rating and a note (ADR-0019). */
export function LibraryPanel({ title }: { title: TitleDetail }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  // A failed fetch is said, not shown as "not in your library": that would offer to add what may be there.
  const { data: entry, error: failed, reload: load, setData: setEntry } = useResource((signal) => api.entry(title.kind, title.externalId, signal), [title.kind, title.externalId]);

  const [completing, setCompleting] = useState(false);

  const run = (work: () => Promise<LibraryEntry | null>) => {
    setBusy(true);
    work()
      .then((next) => {
        setEntry(next);
        // Only a show's last episode gets here completed: the dialog follows what is already saved.
        if (next?.status === "completed" && entry?.status !== "completed") setCompleting(true);
      })
      .catch((e: unknown) => toast({ tone: "error", message: errorMessage(e) }))
      .finally(() => setBusy(false));
  };
  const setStatus = (status: Status) => {
    if (status === entry?.status) return;
    if (status === "completed") setCompleting(true);
    else run(() => api.setEntry(title.kind, title.externalId, status));
  };
  const dot = (s: Status) => <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: `var(--tag-${STATUS_COLOR[s]}-ink)` }} />;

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
  const offerNext = isShow && next !== null && (entry === null || entry.status === "planned");

  return (
    // Full-size controls need more than the kit's 4px between rows to read as separate rows.
    <PropertyList aria-label="In your library" className="gap-3">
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
          // One menu: where the title stands, and under a rule, taking it out of the library.
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" loading={busy} aria-label={`Status: ${STATUS_LABELS[entry.status]}`}>
                {dot(entry.status)}
                {STATUS_LABELS[entry.status]}
                <ChevronDown className="opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup value={entry.status} onValueChange={(v) => setStatus(v as Status)}>
                {STATUSES.map((s) => (
                  <DropdownMenuRadioItem key={s} value={s}>
                    <span className="flex items-center gap-2">
                      {dot(s)}
                      {STATUS_LABELS[s]}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                danger
                onSelect={async () => {
                  const yes = await confirm({ title: `Remove ${title.name} from your library?`, description: "Its status, progress and dates go. Your reviews of it stay.", confirmLabel: "Remove", danger: true });
                  if (yes) run(() => api.removeEntry(title.kind, title.externalId).then(() => null));
                }}
              >
                <Trash2 />
                Remove from library
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </Property>

      {(tracksEpisodes || offerNext) && (
        <Property icon={TrendingUp} label="Progress">
          {tracksEpisodes && entry !== null ? (
            // The stepper is where you are and how to move on (+ is the next episode), so nothing else repeats it.
            <span className="flex flex-wrap items-center gap-x-3 gap-y-2 text-body sm:text-sm">
              <EpisodeStepper title={title} current={entry.progress} onSave={(progress) => run(() => api.setEntry(title.kind, title.externalId, entry.status, progress))} />
              <span className="flex items-center gap-2 whitespace-nowrap tabular-nums text-ink-secondary">
                <ProgressBar size="sm" value={entry.watchedEpisodes} max={entry.totalEpisodes} label="Episodes watched" className="w-20" />
                {Math.round((entry.watchedEpisodes / Math.max(entry.totalEpisodes, 1)) * 100)}%{next === null && title.airing ? " · caught up" : ""}
              </span>
            </span>
          ) : (
            // Not started yet: one press starts it at the first episode.
            <Button size="sm" loading={busy} onClick={() => run(() => api.watchedNext(title.kind, title.externalId))}>
              <SkipForward />
              Watched {formatProgress(next!)}
            </Button>
          )}
        </Property>
      )}

      {entry !== null && (entry.startedAt !== null || entry.status === "completed") && (
        <Property icon={CalendarDays} label="Watched">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-2 px-1.5 text-body text-ink-secondary sm:text-sm">
            {entry.startedAt !== null && <span className="whitespace-nowrap">Started {day(entry.startedAt)}{entry.status === "completed" && " ·"}</span>}
            {entry.status === "completed" && (
              <span className="flex max-w-full flex-wrap items-center gap-2">
                {entry.startedAt === null ? "Finished" : "finished"}
                <DatePicker
                  aria-label="Finished on"
                  size="sm"
                  // Wide enough for the year, which the kit leaves out of a narrower field.
                  className="w-56 max-w-full"
                  clearable={false}
                  max={today()}
                  disabled={busy}
                  value={entry.finishedAt === null ? null : localDay(entry.finishedAt)}
                  onChange={(picked) => {
                    if (picked === null || (entry.finishedAt !== null && picked === localDay(entry.finishedAt))) return;
                    run(() => api.setFinished(title.kind, title.externalId, finishOn(picked, entry.startedAt)));
                  }}
                />
              </span>
            )}
          </span>
        </Property>
      )}
      <CompleteDialog title={title} entry={entry} open={completing} onClose={() => setCompleting(false)} onSaved={setEntry} />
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
        // Room for three digits between the steppers, which the kit makes larger on a touch screen.
        className="w-28 [@media(pointer:coarse)]:w-[8.5rem]"
        onChange={(e) => {
          setEpisode(e);
          save(season, e);
        }}
      />
      <span className="text-ink-tertiary tabular-nums">of {max}</span>
    </span>
  );
}
