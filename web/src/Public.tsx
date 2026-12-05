import { useEffect, useState, type ReactNode } from "react";
import { api, NotFound } from "./api.ts";
import { Link } from "./routing.ts";
import { tmdbImage } from "../../src/catalog/shared.ts";
import { reviewSlug } from "../../src/people/shared.ts";
import type { PublicProfile, PublicReview, PublicReviewSummary } from "../../src/public/shared.ts";
import { BrandMark } from "@/components/brand-mark.tsx";
import { coverSrc } from "@/components/cover-picker.tsx";
import { REVIEW_EXTENSIONS } from "@/components/review-editor.tsx";
import { DocumentView } from "@kujoforall/paper-ui/editor";
import { toKit } from "@/lib/review-blocks.ts";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Image, Rating, ThemeToggle } from "@kujoforall/paper-ui";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

/** The frame of a page anyone can read: no sidebar, the name of the place, a way in. */
function PublicFrame({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="flex h-12 items-center gap-2 px-4">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold text-ink">
          <BrandMark className="size-5 text-caption" />
          medialogue
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <Link href={signedIn ? "/" : "/?from=public"} className="rounded-control px-2 py-1 text-sm text-ink-secondary hover:bg-tint-hover hover:text-ink">
            {signedIn ? "Your library" : "Sign in"}
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="@container">{children}</main>
    </div>
  );
}

function Missing({ what }: { what: string }) {
  return (
    <div className="mx-auto max-w-xl px-5 pt-24 text-center">
      <h1 className="text-title text-ink">Nothing here</h1>
      <p className="mt-3 text-ink-secondary">This {what} doesn't exist, or isn't public.</p>
    </div>
  );
}

const subject = (r: PublicReviewSummary) => (r.seasonName === null ? r.title.name : `${r.title.name} · ${r.seasonName}`);
const pathOf = (handle: string, r: PublicReviewSummary) => `/@${handle}/${reviewSlug(r.title.name, r.title.kind, r.title.externalId, r.season)}`;

export function PublicReviewPage({ handle, slug, signedIn }: { handle: string; slug: string; signedIn: boolean }) {
  const [review, setReview] = useState<PublicReview | null | undefined>(undefined);

  useEffect(() => {
    api.publicReview(handle, slug).then(setReview, (e: unknown) => setReview(e instanceof NotFound ? null : undefined));
  }, [handle, slug]);

  useEffect(() => {
    if (review) document.title = `${review.author.name} on ${subject(review)} · medialogue`;
  }, [review]);

  if (review === undefined) return <PublicFrame signedIn={signedIn}>{null}</PublicFrame>;
  if (review === null) return <PublicFrame signedIn={signedIn}><Missing what="review" /></PublicFrame>;

  const cover = coverSrc(review.header) ?? (review.title.posterPath === null ? null : tmdbImage(review.title.posterPath, "w780"));

  return (
    <PublicFrame signedIn={signedIn}>
      <article className="mx-auto w-full max-w-[46rem] animate-rise-in px-5 pb-24 sm:px-8">
        {review.header !== null && cover !== null && <Image src={cover} alt="" className="-mx-5 mb-8 h-56 rounded-none sm:mx-0 sm:h-72 sm:rounded-surface" />}
        <header className="flex items-end gap-5 pt-6">
          <Poster path={review.title.posterPath} alt={`Poster for ${review.title.name}`} size="w185" className="w-20 shrink-0 shadow-md sm:w-24" />
          <div className="min-w-0">
            <p className="mb-2 flex items-center gap-1.5 text-caption text-ink-secondary">
              <TitleLabel title={review.title} size="sm" />
              {review.title.releasedOn?.slice(0, 4)}
            </p>
            <h1 className="text-title text-ink">{review.title.name}</h1>
            {review.seasonName !== null && <p className="mt-1 text-lg text-ink-secondary">{review.seasonName}</p>}
          </div>
        </header>

        <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-secondary">
          {review.rating !== null && <Rating value={review.rating} step={0.5} readOnly label={`${review.rating} out of 5 stars`} />}
          <span>
            by{" "}
            <Link href={`/@${review.author.handle}`} className="font-medium text-ink hover:underline">
              {review.author.name}
            </Link>
          </span>
          <span>· {day(review.publishedAt)}</span>
        </div>
        {review.verdict !== "" && <p className="mt-3 text-xl font-medium text-ink">{review.verdict}</p>}

        <div className="mt-8 text-ink">
          <DocumentView blocks={toKit(review.blocks)} extensions={REVIEW_EXTENSIONS} />
        </div>

        <TmdbCredit />
      </article>
    </PublicFrame>
  );
}

export function PublicProfilePage({ handle, signedIn }: { handle: string; signedIn: boolean }) {
  const [profile, setProfile] = useState<PublicProfile | null | undefined>(undefined);

  useEffect(() => {
    api.publicProfile(handle).then(setProfile, (e: unknown) => setProfile(e instanceof NotFound ? null : undefined));
  }, [handle]);

  useEffect(() => {
    if (profile) document.title = `${profile.author.name} (@${profile.author.handle}) · medialogue`;
  }, [profile]);

  if (profile === undefined) return <PublicFrame signedIn={signedIn}>{null}</PublicFrame>;
  if (profile === null) return <PublicFrame signedIn={signedIn}><Missing what="person" /></PublicFrame>;

  return (
    <PublicFrame signedIn={signedIn}>
      <div className="mx-auto w-full max-w-[52rem] animate-rise-in px-5 pt-10 pb-24 sm:px-8">
        <div className="flex items-center gap-4">
          <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-accent-tint text-xl font-semibold text-accent-text">
            {profile.author.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h1 className="text-title text-ink">{profile.author.name}</h1>
            <p className="text-ink-secondary">
              @{profile.author.handle} · {profile.reviews.length} review{profile.reviews.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        {profile.reviews.length === 0 ? (
          <p className="mt-12 text-ink-secondary">No public reviews yet.</p>
        ) : (
          <ul className="mt-10 grid gap-4">
            {profile.reviews.map((r) => (
              <li key={pathOf(profile.author.handle, r)}>
                <Link href={pathOf(profile.author.handle, r)} className="flex gap-4 rounded-surface p-3 shadow-[inset_0_0_0_1px_var(--hairline)] transition-colors duration-100 hover:bg-tint-hover">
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
              </li>
            ))}
          </ul>
        )}
      </div>
    </PublicFrame>
  );
}
