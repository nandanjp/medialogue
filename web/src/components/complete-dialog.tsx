import { useState } from "react";
import { api } from "../api.ts";
import type { TitleDetail } from "../../../src/catalog/shared.ts";
import { finishOn, type LibraryEntry } from "../../../src/library/shared.ts";
import { MAX_VERDICT } from "../../../src/reviews/shared.ts";
import { Poster } from "@/components/poster.tsx";
import { RatingStepper } from "@/components/rating.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { genreColor } from "@/lib/library-facts.ts";
import { libraryChanged } from "@/lib/library-events.ts";
import { errorMessage, formatCount, localDay, yearOf } from "@/lib/format.ts";
import { Badge, Button, DatePicker, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, Textarea, useToast } from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { today } from "@kujoforall/paper-ui/lib/dates";

/* Completing a title (ADR-0019): what is being completed, to confirm it, then the day
   it was finished, a rating and a note, in one place. The rating and the note are the
   review's rating and verdict. For a show that completed itself on its last episode
   the entry is already saved, and closing leaves it so. */
export function CompleteDialog({ title, entry, open, onClose, onSaved }: { title: TitleDetail; entry: LibraryEntry | null; open: boolean; onClose: () => void; onSaved: (entry: LibraryEntry) => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {/* Mounted when opened, so each opening starts from what is saved. */}
      <DialogContent>{open && <Form title={title} entry={entry} onClose={onClose} onSaved={onSaved} />}</DialogContent>
    </Dialog>
  );
}

function Form({ title, entry, onClose, onSaved }: { title: TitleDetail; entry: LibraryEntry | null; onClose: () => void; onSaved: (entry: LibraryEntry) => void }) {
  const toast = useToast();
  const { kind, externalId } = title;
  const already = entry?.status === "completed";
  // An earlier review's rating and verdict are filled in. If it can't be read the fields start empty, and only what is then changed is sent.
  const { data: review, error } = useResource((signal) => api.review(kind, externalId, null, signal), [kind, externalId]);
  const known = review !== undefined || error !== null;
  const before = { rating: review?.rating ?? null, verdict: review?.verdict ?? "" };
  const [date, setDate] = useState(already && entry.finishedAt !== null ? localDay(entry.finishedAt) : today());
  // Undefined until touched, so what the review holds shows once it has loaded.
  const [rated, setRated] = useState<number | null>();
  const [written, setWritten] = useState<string>();
  const rating = rated === undefined ? before.rating : rated;
  const note = written ?? before.verdict;
  const [busy, setBusy] = useState(false);

  const facts = [yearOf(title.releasedOn), kind === "tv" && title.episodeCount !== null && formatCount(title.episodeCount, "episode")].filter(Boolean);

  const save = async () => {
    setBusy(true);
    let completed = already;
    try {
      if (!already) onSaved(date === today() ? await api.setEntry(kind, externalId, "completed") : await api.setFinished(kind, externalId, finishOn(date, entry?.startedAt ?? null)));
      else if (entry.finishedAt === null || date !== localDay(entry.finishedAt)) onSaved(await api.setFinished(kind, externalId, finishOn(date, entry.startedAt)));
      completed = true;
      const change: { rating?: number | null; verdict?: string } = {};
      if (rating !== before.rating) change.rating = rating;
      if (note.trim() !== before.verdict) change.verdict = note.trim();
      if (Object.keys(change).length > 0) {
        await api.saveReviewDetails(kind, externalId, null, change);
        // The library's rows and this title's reviews show it.
        libraryChanged();
      }
      onClose();
    } catch (e: unknown) {
      // Left open, to try again.
      toast({ tone: "error", message: completed ? `Completed, but your rating and note were not saved: ${errorMessage(e)}` : errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{already ? "You finished it" : "Mark as completed"}</DialogTitle>
        <DialogDescription>{already ? "It's in your library as completed. Add when, and what you made of it." : "When you finished it, and what you made of it."}</DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4 sm:gap-5">
        <div className="flex gap-4 rounded-surface bg-surface-sunken p-3">
          <Poster path={title.posterPath} alt="" size="w185" className="w-16 shrink-0 self-start sm:w-20" />
          <div className="grid min-w-0 content-start gap-1.5">
            <p className="leading-snug font-semibold text-balance text-ink">{title.name}</p>
            {title.originalName !== title.name && (
              <p className="text-sm text-ink-secondary" lang={title.originalLanguage}>
                {title.originalName}
              </p>
            )}
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-secondary tabular-nums">
              <TitleLabel title={title} size="sm" />
              {facts.join(" · ")}
            </p>
            {title.genres.length > 0 && (
              <ul aria-label="Genres" className="flex flex-wrap gap-1.5">
                {title.genres.map((g) => (
                  <li key={g} className="flex">
                    <Badge size="sm" color={genreColor(g)}>
                      {g}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            {kind === "tv" && !already && title.episodeCount !== null && <p className="text-caption text-ink-tertiary">Every episode will be marked watched.</p>}
          </div>
        </div>
        {/* One under the other on a phone, where half the width is too little for the date's year. */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Finished on">
            <DatePicker size="sm" className="max-w-56" clearable={false} max={today()} disabled={busy} value={date} onChange={(picked) => picked !== null && setDate(picked)} />
          </Field>
          <Field label="Rating">
            <RatingStepper value={rating} disabled={busy || !known} onChange={setRated} />
          </Field>
        </div>
        <Field
          label="Note"
          hint={
            review?.visibility === "public"
              ? "Your review of this is published: a rating or note changed here changes what everyone reads."
              : "Optional. It becomes your review's verdict."
          }
        >
          <Textarea rows={1} autoGrow maxRows={5} maxLength={MAX_VERDICT} disabled={busy || !known} value={note} placeholder="What you made of it, in a line" onChange={(e) => setWritten(e.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          {already ? "Not now" : "Cancel"}
        </Button>
        <Button variant="primary" loading={busy} onClick={() => void save()}>
          {already ? "Save" : "Mark completed"}
        </Button>
      </DialogFooter>
    </>
  );
}
