import { useEffect, useRef, useState } from "react";
import { Copy, Globe, ImagePlus, Lock, MoreHorizontal, Trash2 } from "lucide-react";
import { api } from "./api.ts";
import { Link, navigate, titlePath, useCrumbs } from "./routing.ts";
import type { CatalogKind, TitleDetail } from "../../src/catalog/shared.ts";
import { MAX_VERDICT, type Header, type Review } from "../../src/reviews/shared.ts";
import { reviewSlug } from "../../src/people/shared.ts";
import type { Account } from "./api.ts";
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
export function ReviewPage({ kind, id, season, account }: { kind: CatalogKind; id: number; season: number | null; account: Account }) {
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

      <Sharing
        account={account}
        review={review}
        path={account.handle === null ? null : `/@${account.handle}/${reviewSlug(title.name, kind, id, season)}`}
        onChange={(visibility) => api.saveReviewDetails(kind, id, season, { visibility }).then(setReview)}
      />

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

/**
 * Private or public, said plainly: what publishing shows, under which name, at
 * which address. Publishing needs a handle first, so it points there.
 */
function Sharing({ account, review, path, onChange }: { account: Account; review: Review | null; path: string | null; onChange: (v: "private" | "public") => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const isPublic = review?.visibility === "public";
  const ready = account.handle !== null && account.publicName !== null;
  const url = path === null ? null : `${window.location.origin}${path}`;

  const set = (v: "private" | "public") => {
    setError(null);
    onChange(v).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      <div role="radiogroup" aria-label="Who can read this review" className="flex rounded-control bg-tint-hover p-0.5">
        {([["private", "Private", Lock], ["public", "Public", Globe]] as const).map(([value, label, Icon]) => {
          const on = (value === "public") === isPublic;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={value === "public" && !ready}
              onClick={() => !on && set(value)}
              className={`flex h-7 items-center gap-1.5 rounded-[3px] px-2.5 font-medium transition-colors duration-100 disabled:text-ink-disabled ${on ? "bg-surface-overlay text-ink shadow-xs" : "text-ink-secondary hover:text-ink"}`}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          );
        })}
      </div>
      {!ready ? (
        <span className="text-ink-secondary">
          To publish, <Link href="/settings" className="font-medium text-ink underline decoration-ink-tertiary underline-offset-2">choose a handle and name</Link> first.
        </span>
      ) : isPublic && url !== null ? (
        <span className="flex min-w-0 items-center gap-2 text-ink-secondary">
          Anyone with the link can read it, as {account.publicName}.
          <Link href={path!} className="truncate font-medium text-ink underline decoration-ink-tertiary underline-offset-2">
            View
          </Link>
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}
            className="flex items-center gap-1 rounded-control px-1.5 py-0.5 hover:bg-tint-hover hover:text-ink"
          >
            <Copy className="size-3.5" />
            {copied ? "Copied" : "Copy link"}
          </button>
        </span>
      ) : (
        <span className="text-ink-secondary">Only you can read this.</span>
      )}
      {error !== null && (
        <span role="alert" className="w-full text-danger">
          {error}
        </span>
      )}
    </div>
  );
}
