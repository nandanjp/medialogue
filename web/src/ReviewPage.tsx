import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, MessageSquareQuote, MoreHorizontal, Share2, Star, Trash2 } from "lucide-react";
import { api, NotFound } from "./api.ts";
import { Link, navigate, titlePath, useCrumbs } from "./routing.ts";
import type { CatalogKind, TitleDetail } from "../../src/catalog/shared.ts";
import { MAX_VERDICT, type Header, type Review } from "../../src/reviews/shared.ts";
import { reviewSlug } from "../../src/people/shared.ts";
import type { Account } from "./api.ts";
import { Cover, CoverPicker } from "@/components/cover-picker.tsx";
import { ReviewEditor } from "@/components/review-editor.tsx";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import {
  Button,
  DocumentLayout,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ErrorState,
  NotFound as NotFoundState,
  Property,
  PropertyList,
  QuietInput,
  Rating,
  ShareLink,
  Skeleton,
  TextLink,
  useConfirm,
  useToast,
} from "@kujoforall/paper-ui";

/** The verdict is saved this long after the last keystroke, and on leaving the field. */
const VERDICT_DELAY_MS = 600;

/* Writing a review, as the kit's document page: the cover (yours, or a still),
   the title's poster where a page's icon sits, the title and season, then its
   properties (rating, verdict, who can read it) and the document below. */
export function ReviewPage({ kind, id, season, account }: { kind: CatalogKind; id: number; season: number | null; account: Account }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [title, setTitle] = useState<TitleDetail | null>(null);
  const [review, setReview] = useState<Review | null | undefined>(undefined);
  const [error, setError] = useState<{ missing: boolean; message: string } | null>(null);
  const [choosingCover, setChoosingCover] = useState(false);
  const seasonName = season === null ? null : (title?.seasons.find((s) => s.number === season)?.name ?? `Season ${season}`);
  useCrumbs([{ label: "Reviews", href: "/reviews" }, { label: title === null ? "…" : seasonName === null ? title.name : `${title.name} · ${seasonName}` }]);

  const load = useCallback(() => {
    setReview(undefined);
    setError(null);
    Promise.all([api.title(kind, id), api.review(kind, id, season)])
      .then(([t, r]) => {
        setTitle(t);
        setReview(r);
      })
      .catch((e: unknown) => setError({ missing: e instanceof NotFound, message: e instanceof Error ? e.message : String(e) }));
  }, [kind, id, season]);
  useEffect(load, [load]);

  if (error?.missing)
    return (
      <div className="px-5 pt-16">
        <NotFoundState title="TMDB has no such title" action={<Button onClick={() => navigate("/reviews")}>Your reviews</Button>} />
      </div>
    );
  if (error !== null)
    return (
      <div className="px-5 pt-16">
        <ErrorState title="This review could not be loaded" detail={error.message} action={<Button onClick={load}>Try again</Button>} />
      </div>
    );
  if (title === null || review === undefined)
    return (
      <div aria-label="Loading" className="mx-auto grid max-w-[44rem] gap-3 px-5 pt-16">
        <Skeleton className="aspect-[2/3] w-24" />
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-6 w-56" />
        <Skeleton className="mt-6 h-40" />
      </div>
    );

  const fail = (e: unknown) => toast({ tone: "error", message: e instanceof Error ? e.message : String(e) });
  const setHeader = (header: Header) => api.saveReviewDetails(kind, id, season, { header }).then(setReview);
  const header = review?.header ?? null;
  const remove = async () => {
    const yes = await confirm({
      title: "Delete this review?",
      description: "Its rating, verdict and everything written go, and a published copy stops working. This can't be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (yes) api.deleteReview(kind, id, season).then(() => navigate(titlePath(kind, id)), fail);
  };

  return (
    <>
      <DocumentLayout
        cover={header === null ? undefined : <Cover header={header} />}
        icon={
          <Link href={titlePath(kind, id)} aria-label={`${title.name}, its page`} className="inline-block">
            <Poster path={title.posterPath} alt="" size="w185" className="w-20 shadow-popover sm:w-24" />
          </Link>
        }
        title={
          <span className="flex items-start gap-3">
            <Link href={titlePath(kind, id)} className="min-w-0 flex-1 hover:underline hover:decoration-ink-tertiary hover:underline-offset-4">
              {title.name}
            </Link>
            <ReviewMenu hasCover={header !== null} canDelete={review !== null} onCover={() => setChoosingCover(true)} onRemoveCover={() => void setHeader(null).catch(fail)} onDelete={() => void remove()} />
          </span>
        }
        meta={
          <p className="flex flex-wrap items-center gap-1.5">
            <TitleLabel title={title} size="sm" />
            {title.releasedOn?.slice(0, 4)}
            {seasonName !== null && <span className="text-ink">· {seasonName}</span>}
          </p>
        }
      >
        <Details kind={kind} id={id} season={season} review={review} account={account} onSaved={setReview} titleName={title.name} />
        <div className="mt-6 sm:-ml-12">
          <ReviewEditor target={{ kind, id, season }} blocks={review?.blocks ?? []} revision={review?.revision ?? 0} />
        </div>
      </DocumentLayout>
      <CoverPicker open={choosingCover} kind={kind} id={id} onPick={setHeader} onClose={() => setChoosingCover(false)} />
    </>
  );
}

function ReviewMenu({ hasCover, canDelete, onCover, onRemoveCover, onDelete }: { hasCover: boolean; canDelete: boolean; onCover: () => void; onRemoveCover: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Review options" className="mt-1 text-ink-secondary">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onCover}>
          <ImagePlus />
          {hasCover ? "Change cover" : "Add cover"}
        </DropdownMenuItem>
        {hasCover && <DropdownMenuItem onSelect={onRemoveCover}>Remove cover</DropdownMenuItem>}
        {canDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem danger onSelect={onDelete}>
              <Trash2 />
              Delete this review
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The review's properties, saved as they change: the rating and who can read it at once, the verdict after a pause. */
function Details({
  kind,
  id,
  season,
  review,
  account,
  titleName,
  onSaved,
}: {
  kind: CatalogKind;
  id: number;
  season: number | null;
  review: Review | null;
  account: Account;
  titleName: string;
  onSaved: (r: Review) => void;
}) {
  const toast = useToast();
  const [rating, setRating] = useState(review?.rating ?? null);
  const [verdict, setVerdict] = useState(review?.verdict ?? "");
  const [sharing, setSharing] = useState(false);
  // The timer reads these, not the render it was set in.
  const latest = useRef(review?.verdict ?? "");
  const saved = useRef(review?.verdict ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const save = (details: { rating?: number | null; verdict?: string; visibility?: "private" | "public" }) =>
    api
      .saveReviewDetails(kind, id, season, details)
      .then(onSaved)
      .catch((e: unknown) => toast({ tone: "error", message: `Not saved: ${e instanceof Error ? e.message : String(e)}` }));

  const flushVerdict = () => {
    clearTimeout(timer.current);
    const next = latest.current.trim();
    if (next === saved.current) return;
    saved.current = next;
    void save({ verdict: next });
  };
  // Leaving the page saves what was typed but not yet saved.
  useEffect(() => () => flushVerdict(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = account.handle !== null && account.publicName !== null;
  const path = account.handle === null ? null : `/@${account.handle}/${reviewSlug(titleName, kind, id, season)}`;

  return (
    <PropertyList aria-label="About this review">
      <Property icon={Star} label="Rating">
        <Rating
          value={rating}
          step={0.5}
          className="px-1.5"
          label="Your rating"
          onChange={(next) => {
            setRating(next);
            void save({ rating: next });
          }}
        />
      </Property>
      <Property icon={MessageSquareQuote} label="Verdict">
        <QuietInput
          value={verdict}
          maxLength={MAX_VERDICT}
          aria-label="Verdict"
          placeholder="Your verdict in one line"
          className="font-medium"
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
        />
      </Property>
      <Property icon={Share2} label="Sharing">
        <ShareLink
          className="w-full px-1.5 pt-1"
          title="Publish"
          url={path === null ? null : `${window.location.origin}${path}`}
          enabled={review?.visibility === "public"}
          busy={sharing || !ready}
          description={`Anyone with the link can read it, as ${account.publicName ?? "you"}.`}
          privateText={
            ready ? (
              "Only you can read this."
            ) : (
              <>
                To publish, <TextLink href="/settings" onClick={(e) => (e.preventDefault(), navigate("/settings"))}>choose a handle and name</TextLink> first.
              </>
            )
          }
          onEnabledChange={(on) => {
            setSharing(true);
            void save({ visibility: on ? "public" : "private" }).finally(() => setSharing(false));
          }}
        />
      </Property>
    </PropertyList>
  );
}
