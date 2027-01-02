import { useState } from "react";
import { ArrowUpRight, PenLine, Star } from "lucide-react";
import { api } from "../api.ts";
import { navigate, reviewPath, titlePath } from "../routing.ts";
import type { LibraryEntry } from "../../../src/library/shared.ts";
import { LibraryPanel } from "@/components/library-panel.tsx";
import { RatingStepper } from "@/components/rating.tsx";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { CastList } from "@/components/cast-list.tsx";
import { genreColor, lengthText, runOf } from "@/lib/library-facts.ts";
import { errorMessage, formatCount, yearOf } from "@/lib/format.ts";
import {
  Badge,
  Button,
  ErrorState,
  Loading,
  Property,
  PropertyList,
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
      {/* Wider than the kit's sheet, so the cast sits two to a row. */}
      <SheetContent side="right" className="w-[min(40rem,100vw)]">{shown !== null && <PeekBody key={`${shown.title.kind}:${shown.title.externalId}`} entry={shown} onChanged={onChanged} />}</SheetContent>
    </Sheet>
  );
}

function Tags({ entry, className }: { entry: LibraryEntry; className: string }) {
  const run = runOf(entry);
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      <TitleLabel title={entry.title} />
      <Badge color={run.color}>{run.name}</Badge>
      {entry.title.genres.map((g) => (
        <Badge key={g} color={genreColor(g)}>
          {g}
        </Badge>
      ))}
    </div>
  );
}

function PeekBody({ entry, onChanged }: { entry: LibraryEntry; onChanged: () => void }) {
  const toast = useToast();
  const { kind, externalId, name } = entry.title;
  // The status and episode controls need the seasons, which only the full title has.
  const { data: detail, error, reload } = useResource((signal) => api.title(kind, externalId, signal), [kind, externalId]);
  // The cast comes apart from the title, as on its page; a failure only leaves it out.
  const { data: extras, error: noExtras } = useResource((signal) => api.titleExtras(kind, externalId, signal), [kind, externalId]);
  const [rating, setRating] = useState(entry.review?.rating ?? null);
  // A rating given elsewhere (the dialog on completing) arrives with the list's reload.
  const [listed, setListed] = useState(entry.review?.rating ?? null);
  if ((entry.review?.rating ?? null) !== listed) {
    setListed(entry.review?.rating ?? null);
    setRating(entry.review?.rating ?? null);
  }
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
      <SheetHeader className="grid gap-4 pr-8">
        <div className="flex gap-4 sm:gap-5">
          {/* At the top, not stretched to the height of the words beside it. */}
          <Poster path={entry.title.posterPath} alt="" size="w342" className="w-24 shrink-0 self-start sm:w-36" />
          <div className="grid min-w-0 content-start gap-2 sm:gap-3">
            <div className="grid gap-1">
              <SheetTitle className="text-xl leading-tight font-semibold text-balance sm:text-2xl">{name}</SheetTitle>
              {detail !== undefined && detail.originalName !== name && <SheetDescription className="text-sm sm:text-base">{detail.originalName}</SheetDescription>}
            </div>
            {/* Each fact kept whole, so a narrow screen breaks between them, not inside one. */}
            {facts.length > 0 && (
              <p className="flex flex-wrap gap-x-1.5 text-sm text-ink-secondary tabular-nums sm:text-base">
                {facts.map((f, i) => (
                  <span key={i} className="whitespace-nowrap">
                    {i > 0 && "· "}
                    {f}
                  </span>
                ))}
              </p>
            )}
            <Tags entry={entry} className="max-sm:hidden" />
          </div>
        </div>
        {/* On a phone the tags take the sheet's width under the poster, not a narrow column beside it. */}
        <Tags entry={entry} className="sm:hidden" />
      </SheetHeader>
      <SheetBody className="@container grid content-start gap-8">
        {detail === undefined ? (
          error !== null ? (
            <ErrorState compact title="This title couldn't be loaded" detail={errorMessage(error)} action={<Button size="sm" onClick={reload}>Try again</Button>} />
          ) : (
            <Loading label="Loading the title" className="grid gap-3">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-16 w-80" />
              <Skeleton className="h-20 w-full" />
            </Loading>
          )
        ) : (
          <>
            <div className="grid gap-3">
              <LibraryPanel title={detail} />
              <PropertyList aria-label="Your review">
                <Property icon={Star} label="Rating">
                  <RatingStepper settle value={rating} onChange={rate} />
                </Property>
              </PropertyList>
            </div>
            {detail.overview !== "" && <p className="text-base leading-relaxed text-ink-secondary">{detail.overview}</p>}
          </>
        )}
        {noExtras === null && <CastList cast={extras?.cast} isSeries={kind === "tv"} />}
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
