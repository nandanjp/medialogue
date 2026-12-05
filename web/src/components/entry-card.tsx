import { SkipForward } from "lucide-react";
import { formatProgress, type LibraryEntry } from "../../../src/library/shared.ts";
import { Link, titlePath } from "../routing.ts";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { Button, ImageCard, ProgressBar } from "@kujoforall/paper-ui";

/** A library entry as the kit's picture card; a show being watched gets its progress and a next-episode button. */
export function EntryCard({ entry, busy, onNext }: { entry: LibraryEntry; busy?: boolean; onNext?: () => void }) {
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
      {onNext !== undefined && showsProgress && entry.status === "watching" && entry.watchedEpisodes < entry.totalEpisodes && (
        <Button size="sm" variant="ghost" className="mt-1 -ml-2 text-ink-secondary" onClick={onNext} loading={busy}>
          <SkipForward />
          Next episode
        </Button>
      )}
    </div>
  );
}
