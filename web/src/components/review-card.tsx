import { reviewSlug } from "../../../src/people/shared.ts";
import type { CommunityReview } from "../../../src/public/shared.ts";
import { Link } from "../routing.ts";
import { coverSrc } from "@/components/cover-picker.tsx";
import { Poster } from "@/components/poster.tsx";
import { cn } from "@kujoforall/paper-ui/lib/utils";
import { Image, Rating } from "@kujoforall/paper-ui";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export const publicReviewPath = (r: CommunityReview) => `/@${r.author.handle}/${reviewSlug(r.title.name, r.title.kind, r.title.externalId, r.season)}`;

/**
 * Someone's published review, as a card that opens it. `showTitle` is off on a
 * title's own page, where every card is about the same thing.
 */
export function ReviewCard({ review, showTitle = true, mine = false }: { review: CommunityReview; showTitle?: boolean; mine?: boolean }) {
  const cover = coverSrc(review.header);
  return (
    <Link href={publicReviewPath(review)} className="group flex h-full flex-col overflow-hidden rounded-surface shadow-[inset_0_0_0_1px_var(--hairline)] transition-[background-color,box-shadow] duration-150 hover:bg-tint-hover hover:shadow-[inset_0_0_0_1px_var(--hairline-strong)]">
      {showTitle && cover !== null && <Image src={cover} alt="" aspect={16 / 7} loading="lazy" className="rounded-none" />}
      <div className="flex flex-1 gap-3 p-4">
        {showTitle && cover === null && <Poster path={review.title.posterPath} alt="" size="w185" className="w-12 shrink-0 self-start" />}
        <div className="flex min-w-0 flex-1 flex-col">
          {showTitle && (
            <p className="truncate text-sm font-medium text-ink">
              {review.title.name}
              {review.seasonName !== null && <span className="font-normal text-ink-secondary"> · {review.seasonName}</span>}
            </p>
          )}
          {!showTitle && review.seasonName !== null && <p className="text-caption font-medium text-ink-secondary">{review.seasonName}</p>}
          {review.rating !== null && <Rating value={review.rating} step={0.5} readOnly size="sm" label={`${review.rating} out of 5 stars`} className={cn(showTitle && "mt-1")} />}
          {review.verdict !== "" && <p className="mt-2 font-medium text-ink">{review.verdict}</p>}
          {review.excerpt !== "" && <p className="mt-1 line-clamp-3 text-sm text-ink-secondary">{review.excerpt}</p>}
          <p className="mt-auto pt-3 text-caption text-ink-tertiary">
            {mine ? "You" : review.author.name} · @{review.author.handle} · {day(review.publishedAt)}
          </p>
        </div>
      </div>
    </Link>
  );
}
