import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { formatProgress, type LibraryEntry } from "../../../src/library/shared.ts";
import { Link, titlePath } from "../routing.ts";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { Button, ImageCard, ProgressBar } from "@kujoforall/paper-ui";

/** A library entry as the kit's picture card; a show being watched gets its progress, and a button naming the episode it marks watched. */
export function EntryCard({ entry, busy, onNext, action }: { entry: LibraryEntry; busy?: boolean; onNext?: () => void; /** A button under the card in place of the next-episode one ("Review it"). */ action?: ReactNode }) {
  const t = entry.title;
  const showsProgress = t.kind === "tv" && entry.status !== "planned" && entry.status !== "completed" && entry.totalEpisodes > 0;
  return (
    <div>
      <ImageCard>
        <Link href={titlePath(t.kind, t.externalId)} aria-label={t.name} className="block focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
          <Poster path={t.posterPath} alt="" className="rounded-none shadow-none" />
        </Link>
      </ImageCard>
      <Link href={titlePath(t.kind, t.externalId)} tabIndex={-1} className="mt-2 line-clamp-2 text-sm font-medium text-ink hover:underline">
        {t.name}
      </Link>
      <p className="mt-1 flex items-center gap-1.5 text-caption text-ink-secondary">
        <TitleLabel title={t} size="sm" />
        {showsProgress && <span className="tabular-nums">{entry.progress === null ? "Not started" : formatProgress(entry.progress)}</span>}
      </p>
      {showsProgress && <ProgressBar size="sm" value={entry.watchedEpisodes} max={entry.totalEpisodes} label={`${t.name}, episodes watched`} className="mt-2" />}
      {onNext !== undefined && showsProgress && entry.status === "watching" && entry.next !== null && (
        // Says which episode it records ("Watched E10"), the season too when it moves on to the next one;
        // short enough for a phone's card, and in full for a screen reader.
        <Button size="sm" variant="ghost" className="mt-1 -ml-2 text-ink-secondary" onClick={onNext} loading={busy} aria-label={`Mark ${formatProgress(entry.next)} of ${t.name} watched`}>
          <Check />
          Watched {entry.progress !== null && entry.next.season === entry.progress.season ? `E${entry.next.episode}` : formatProgress(entry.next)}
        </Button>
      )}
      {action}
    </div>
  );
}
