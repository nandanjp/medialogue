import { useEffect, useRef, useState } from "react";
import { ImagePlus, MoreHorizontal, Trash2 } from "lucide-react";
import { api } from "./api.ts";
import { Link, navigate, titlePath, useCrumbs } from "./routing.ts";
import type { CatalogKind, TitleDetail } from "../../src/catalog/shared.ts";
import { MAX_VERDICT, type Header, type Review } from "../../src/reviews/shared.ts";
import { Cover, CoverPicker } from "@/components/cover-picker.tsx";
import { DocumentEditor } from "./editor/document-editor.tsx";
import { Poster } from "@/components/poster.tsx";
import { StarInput } from "@/components/stars.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { Button } from "@/ui/button.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/dropdown-menu.tsx";

/** The verdict is saved this long after the last keystroke, and on leaving the field. */
const VERDICT_DELAY_MS = 600;

/** Writing a review: the rating and the one-line verdict on top, the document below. */
export function ReviewPage({ kind, id, season }: { kind: CatalogKind; id: number; season: number | null }) {
  const [title, setTitle] = useState<TitleDetail | null>(null);
  const [review, setReview] = useState<Review | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [choosingCover, setChoosingCover] = useState(false);
  const seasonName = season === null ? null : (title?.seasons.find((s) => s.number === season)?.name ?? `Season ${season}`);
  useCrumbs([{ label: "Reviews", href: "/reviews" }, { label: title === null ? "…" : seasonName === null ? title.name : `${title.name} · ${seasonName}` }]);

  useEffect(() => {
    setReview(undefined);
    Promise.all([api.title(kind, id), api.review(kind, id, season)])
      .then(([t, r]) => {
        setTitle(t);
        setReview(r);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [kind, id, season]);

  if (error !== null) return <p role="alert" className="text-danger">{error}</p>;
  if (title === null || review === undefined) return null;

  const setHeader = (header: Header) => api.saveReviewDetails(kind, id, season, { header }).then(setReview);
  const header = review?.header ?? null;

  return (
    <article>
      <Cover header={header} onChange={() => setChoosingCover(true)} onRemove={() => void setHeader(null)} />
      <header className="flex items-end gap-5">
        <Link href={titlePath(kind, id)} className="shrink-0">
          <Poster path={title.posterPath} alt={`Poster for ${title.name}`} size="w185" className="w-20 shadow-md sm:w-24" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="mb-2 flex items-center gap-1.5 text-caption text-ink-secondary">
            <TitleLabel title={title} size="sm" />
            {title.releasedOn?.slice(0, 4)}
          </p>
          <h1 className="text-title text-ink">
            <Link href={titlePath(kind, id)} className="hover:underline hover:decoration-ink-tertiary hover:underline-offset-4">
              {title.name}
            </Link>
          </h1>
          {seasonName !== null && <p className="mt-1 text-lg text-ink-secondary">{seasonName}</p>}
        </div>
        <div className="flex gap-1 self-start">
          {header === null && !choosingCover && (
            <Button variant="ghost" size="sm" onClick={() => setChoosingCover(true)} className="text-ink-secondary">
              <ImagePlus />
              Add cover
            </Button>
          )}
          {review !== null && <ReviewMenu onDelete={() => api.deleteReview(kind, id, season).then(() => navigate(titlePath(kind, id)))} />}
        </div>
      </header>

      {choosingCover && <CoverPicker kind={kind} id={id} onPick={setHeader} onClose={() => setChoosingCover(false)} />}

      <Details kind={kind} id={id} season={season} review={review} onSaved={setReview} />

      <div className="mt-10 -ml-12 max-md:-ml-10">
        <DocumentEditor owner={{ kind, id, season }} blocks={review?.blocks ?? []} revision={review?.revision ?? 0} />
      </div>
    </article>
  );
}

function ReviewMenu({ onDelete }: { onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Review options" className="text-ink-secondary">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem danger onSelect={onDelete}>
          <Trash2 />
          Delete this review
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Rating and verdict, saved as they change: the rating at once, the verdict after a pause. */
function Details({ kind, id, season, review, onSaved }: { kind: CatalogKind; id: number; season: number | null; review: Review | null; onSaved: (r: Review) => void }) {
  const [rating, setRating] = useState(review?.rating ?? null);
  const [verdict, setVerdict] = useState(review?.verdict ?? "");
  const [error, setError] = useState<string | null>(null);
  // The timer reads these, not the render it was set in.
  const latest = useRef(review?.verdict ?? "");
  const saved = useRef(review?.verdict ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const save = (details: { rating?: number | null; verdict?: string }) => {
    setError(null);
    api
      .saveReviewDetails(kind, id, season, details)
      .then(onSaved)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  const flushVerdict = () => {
    clearTimeout(timer.current);
    const next = latest.current.trim();
    if (next === saved.current) return;
    saved.current = next;
    save({ verdict: next });
  };

  // Leaving the page saves what was typed but not yet saved.
  useEffect(() => () => flushVerdict(), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mt-8 grid gap-4">
      <StarInput
        value={rating}
        onChange={(next) => {
          setRating(next);
          save({ rating: next });
        }}
      />
      <input
        value={verdict}
        maxLength={MAX_VERDICT}
        onChange={(e) => {
          setVerdict(e.target.value);
          latest.current = e.target.value;
          clearTimeout(timer.current);
          timer.current = setTimeout(flushVerdict, VERDICT_DELAY_MS);
        }}
        onBlur={flushVerdict}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        placeholder="Your verdict in one line"
        aria-label="Verdict"
        className="w-full bg-transparent text-xl font-medium text-ink outline-none placeholder:text-ink-tertiary"
      />
      {error !== null && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
