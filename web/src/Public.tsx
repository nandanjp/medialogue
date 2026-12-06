import { useEffect, type ReactNode } from "react";
import { PenLine } from "lucide-react";
import { api, NotFound } from "./api.ts";
import { Link } from "./routing.ts";
import { reviewSlug } from "../../src/people/shared.ts";
import type { PublicReviewSummary } from "../../src/public/shared.ts";
import { BrandMark } from "@/components/brand-mark.tsx";
import { Cover } from "@/components/cover-picker.tsx";
import { REVIEW_EXTENSIONS } from "@/components/review-editor.tsx";
import { DocumentView } from "@kujoforall/paper-ui/editor";
import { toKit } from "@/lib/review-blocks.ts";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import {
  Avatar,
  Button,
  Card,
  DocumentLayout,
  EmptyState,
  Loading,
  Page,
  PageHeader,
  Rating,
  Skeleton,
  TextLink,
  ThemeToggle,
  TopBarShell,
} from "@kujoforall/paper-ui";
import { formatCount } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { Failed, Missing, PosterSkeleton } from "@/components/states.tsx";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

/** The frame of a page anyone can read: the kit's top bar with the name of the place and a way in, no sidebar. */
function PublicFrame({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  return (
    <TopBarShell
      width="reading"
      brand={
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold text-ink">
          <BrandMark className="size-5 text-caption" />
          medialogue
        </Link>
      }
      actions={
        <>
          <Button variant="ghost" size="sm" asChild>
            <Link href={signedIn ? "/" : "/?from=public"}>{signedIn ? "Your library" : "Sign in"}</Link>
          </Button>
          <ThemeToggle />
        </>
      }
    >
      {children}
    </TopBarShell>
  );
}

/** The states every public page shares: loading, gone or private (one answer, so a private page does not say it exists), and a failure with a retry. */
function Unready({ error, what, retry }: { error: Error | null; what: string; retry: () => void }) {
  if (error instanceof NotFound) return <Missing title="Nothing here" description={`This ${what} doesn't exist, or isn't public.`} href="/" action="Go to medialogue" />;
  if (error !== null) return <Failed title={`This ${what} could not be loaded`} error={error} retry={retry} />;
  return (
    <Loading label={`Loading the ${what}`} className="mx-auto grid max-w-measure gap-3 px-5 pt-12">
      <PosterSkeleton className="w-24" />
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-5 w-56" />
      <Skeleton className="mt-6 h-40" />
    </Loading>
  );
}

const subject = (r: PublicReviewSummary) => (r.seasonName === null ? r.title.name : `${r.title.name} · ${r.seasonName}`);
const pathOf = (handle: string, r: PublicReviewSummary) => `/@${handle}/${reviewSlug(r.title.name, r.title.kind, r.title.externalId, r.season)}`;

/** A published review, as the kit's document page: read-only, the same shape it was written in. */
export function PublicReviewPage({ handle, slug, signedIn }: { handle: string; slug: string; signedIn: boolean }) {
  const { data: review, error, reload } = useResource((signal) => api.publicReview(handle, slug, signal), [handle, slug]);
  useEffect(() => {
    if (review) document.title = `${review.author.name} on ${subject(review)} · medialogue`;
  }, [review]);

  return (
    <PublicFrame signedIn={signedIn}>
      {review === undefined ? (
        <Unready error={error} what="review" retry={reload} />
      ) : (
        <DocumentLayout
          className="animate-rise-in"
          cover={review.header === null ? undefined : <Cover header={review.header} />}
          icon={<Poster path={review.title.posterPath} alt="" size="w185" className="w-20 shadow-popover sm:w-24" />}
          title={review.title.name}
          meta={
            <div className="grid gap-3">
              <p className="flex flex-wrap items-center gap-1.5">
                <TitleLabel title={review.title} size="sm" />
                {review.title.releasedOn?.slice(0, 4)}
                {review.seasonName !== null && <span className="text-ink">· {review.seasonName}</span>}
              </p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {review.rating !== null && <Rating value={review.rating} step={0.5} readOnly label={`${review.rating} out of 5 stars`} />}
                <span className="flex items-center gap-1.5">
                  <Avatar name={review.author.name} size="xs" />
                  <TextLink asChild>
                    <Link href={`/@${review.author.handle}`}>{review.author.name}</Link>
                  </TextLink>
                </span>
                <span>{day(review.publishedAt)}</span>
              </p>
            </div>
          }
        >
          {review.verdict !== "" && <p className="text-lead font-medium text-ink">{review.verdict}</p>}
          <div className="text-ink">
            <DocumentView blocks={toKit(review.blocks)} extensions={REVIEW_EXTENSIONS} />
          </div>
          <TmdbCredit />
        </DocumentLayout>
      )}
    </PublicFrame>
  );
}

/** Someone's public page: who they are, and the reviews they've published, newest first. */
export function PublicProfilePage({ handle, signedIn }: { handle: string; signedIn: boolean }) {
  const { data: profile, error, reload } = useResource((signal) => api.publicProfile(handle, signal), [handle]);
  useEffect(() => {
    if (profile) document.title = `${profile.author.name} (@${profile.author.handle}) · medialogue`;
  }, [profile]);

  return (
    <PublicFrame signedIn={signedIn}>
      {profile === undefined ? (
        <Unready error={error} what="person" retry={reload} />
      ) : (
        <Page width="reading" className="animate-rise-in">
          <div className="flex items-center gap-4">
            <Avatar name={profile.author.name} size="lg" />
            <PageHeader
              className="mb-0"
              title={profile.author.name}
              lead={`@${profile.author.handle} · ${formatCount(profile.reviews.length, "review")}`}
            />
          </div>
          {profile.reviews.length === 0 ? (
            <EmptyState icon={PenLine} title="No public reviews yet" />
          ) : (
            <ul className="mt-8 grid gap-3">
              {profile.reviews.map((r) => (
                <li key={pathOf(profile.author.handle, r)}>
                  <Card interactive asChild className="flex gap-4 p-3">
                    <Link href={pathOf(profile.author.handle, r)}>
                      <Poster path={r.title.posterPath} alt="" size="w185" className="w-16 shrink-0" />
                      <div className="min-w-0 py-0.5">
                        <p className="font-medium text-ink">{subject(r)}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-caption text-ink-secondary">
                          <TitleLabel title={r.title} size="sm" />
                          {r.rating !== null && <Rating value={r.rating} step={0.5} readOnly size="sm" label={`${r.rating} out of 5 stars`} />}
                          <span>{day(r.publishedAt)}</span>
                        </p>
                        {r.verdict !== "" && <p className="mt-2 font-medium text-ink">{r.verdict}</p>}
                        {r.excerpt !== "" && <p className="mt-1 line-clamp-2 text-sm text-ink-secondary">{r.excerpt}</p>}
                      </div>
                    </Link>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </Page>
      )}
    </PublicFrame>
  );
}
