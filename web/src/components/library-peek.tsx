import { useState } from "react";
import { ArrowUpRight, PenLine, Star } from "lucide-react";
import { api } from "../api.ts";
import { navigate, reviewPath, titlePath } from "../routing.ts";
import type { LibraryEntry } from "../../../src/library/shared.ts";
import { LibraryPanel } from "@/components/library-panel.tsx";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { genreColor, lengthText, runOf } from "@/lib/library-facts.ts";
import { errorMessage, formatCount, yearOf } from "@/lib/format.ts";
import {
  Badge,
  Button,
  ErrorState,
  Loading,
  Property,
  PropertyList,
  Rating,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  useToast,
} from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

/* A library row opened in place: what the title is, and everything about your watch
   of it kept here — status, episode, your rating — without leaving the list. The
   title's own page is a press away for the rest. `entry` is the list's copy, so
   what is changed here shows in the row behind as soon as the list reloads. */
export function LibraryPeek({ entry, onClose, onChanged }: { entry: LibraryEntry | null; onClose: () => void; onChanged: () => void }) {
  // Kept while the sheet slides away, so it doesn't empty as it goes.
  const [last, setLast] = useState(entry);
  if (entry !== null && entry !== last) setLast(entry);
  const shown = entry ?? last;
  return (
    <Sheet open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right">{shown !== null && <PeekBody key={`${shown.title.kind}:${shown.title.externalId}`} entry={shown} onChanged={onChanged} />}</SheetContent>
    </Sheet>
  );
}

function PeekBody({ entry, onChanged }: { entry: LibraryEntry; onChanged: () => void }) {
  const toast = useToast();
  const { kind, externalId, name } = entry.title;
  // The status and episode controls need the seasons, which only the full title has.
  const { data: detail, error, reload } = useResource((signal) => api.title(kind, externalId, signal), [kind, externalId]);
  const [rating, setRating] = useState(entry.review?.rating ?? null);
  const run = runOf(entry);
  const facts = [yearOf(entry.title.releasedOn), kind === "tv" && entry.totalEpisodes > 0 && formatCount(entry.totalEpisodes, "episode"), lengthText(entry)].filter(Boolean);

  const rate = (next: number | null) => {
    const before = rating;
    setRating(next);
    api.saveReviewDetails(kind, externalId, null, { rating: next }).then(onChanged, (e: unknown) => {
      setRating(before);
      toast({ tone: "error", message: `Your rating was not saved: ${errorMessage(e)}` });
    });
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle>{name}</SheetTitle>
        {detail !== undefined && detail.originalName !== name && <SheetDescription>{detail.originalName}</SheetDescription>}
      </SheetHeader>
      <SheetBody className="grid content-start gap-6">
        <div className="flex gap-4">
          <Poster path={entry.title.posterPath} alt="" size="w185" className="w-24 shrink-0" />
          <div className="grid content-start gap-2">
            <div className="flex flex-wrap gap-1">
              <TitleLabel title={entry.title} />
              <Badge color={run.color}>{run.name}</Badge>
              {entry.title.genres.map((g) => (
                <Badge key={g} color={genreColor(g)}>
                  {g}
                </Badge>
              ))}
            </div>
            <p className="text-sm text-ink-secondary tabular-nums">{facts.join(" · ")}</p>
          </div>
        </div>

        {detail === undefined ? (
          error !== null ? (
            <ErrorState compact title="This title couldn't be loaded" detail={errorMessage(error)} action={<Button size="sm" onClick={reload}>Try again</Button>} />
          ) : (
            <Loading label="Loading the title" className="grid gap-2">
              <Skeleton className="h-7 w-64" />
              <Skeleton className="h-7 w-72" />
              <Skeleton className="h-16 w-full" />
            </Loading>
          )
        ) : (
          <>
            <div className="grid gap-1">
              <LibraryPanel title={detail} />
              <PropertyList aria-label="Your review">
                <Property icon={Star} label="Rating">
                  <Rating value={rating} step={0.5} className="px-1.5" label="Your rating" onChange={rate} />
                </Property>
              </PropertyList>
            </div>
            {detail.overview !== "" && <p className="line-clamp-6 text-sm leading-relaxed text-ink-secondary">{detail.overview}</p>}
          </>
        )}
      </SheetBody>
      <SheetFooter>
        <Button variant="ghost" onClick={() => navigate(reviewPath(kind, externalId))}>
          <PenLine />
          {entry.review === null && rating === null ? "Write a review" : "Your review"}
        </Button>
        <Button variant="primary" onClick={() => navigate(titlePath(kind, externalId))}>
          Title page
          <ArrowUpRight />
        </Button>
      </SheetFooter>
    </>
  );
}
