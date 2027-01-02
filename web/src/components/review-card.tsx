import { reviewSlug } from "../../../src/people/shared.ts";
import type { CommunityReview } from "../../../src/public/shared.ts";
import { Link } from "../routing.ts";
import { coverSrc } from "@/components/cover-picker.tsx";
import { Poster } from "@/components/poster.tsx";
import { RatingTag } from "@/components/rating.tsx";
import { Avatar, Card, Image } from "@kujoforall/paper-ui";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export const publicReviewPath = (r: CommunityReview) => `/@${r.author.handle}/${reviewSlug(r.title.name, r.title.kind, r.title.externalId, r.season)}`;

/**
 * Someone's published review, as the kit's interactive card that opens it: its
 * cover or the poster, the title, the rating, the verdict and how it begins, and
 * who wrote it. `showTitle` is off on a title's own page, where every card is
 * about the same thing.
 */
export function ReviewCard({ review, showTitle = true, mine = false }: { review: CommunityReview; showTitle?: boolean; mine?: boolean }) {
  const cover = coverSrc(review.header);
  return (
    <Card interactive asChild className="flex h-full flex-col overflow-hidden p-0">
      <Link href={publicReviewPath(review)}>
        {showTitle && cover !== null && <Image src={cover} alt="" aspect={16 / 7} loading="lazy" className="rounded-none" />}
        <div className="flex flex-1 gap-3 p-4">
          {showTitle && cover === null && <Poster path={review.title.posterPath} alt="" size="w185" className="w-12 shrink-0 self-start" />}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {showTitle && (
              <p className="truncate text-sm font-medium text-ink">
                {review.title.name}
                {review.seasonName !== null && <span className="font-normal text-ink-secondary"> · {review.seasonName}</span>}
              </p>
            )}
            {!showTitle && review.seasonName !== null && <p className="text-caption font-medium text-ink-secondary">{review.seasonName}</p>}
            {review.rating !== null && <span className="flex"><RatingTag rating={review.rating} size="sm" /></span>}
            {review.verdict !== "" && <p className="mt-1 font-medium text-ink">{review.verdict}</p>}
            {review.excerpt !== "" && <p className="line-clamp-3 text-sm text-ink-secondary">{review.excerpt}</p>}
            <p className="mt-auto flex items-center gap-1.5 pt-3 text-caption text-ink-tertiary">
              <Avatar name={review.author.name} size="xs" />
              <span className="truncate">
                {mine ? "You" : review.author.name} · @{review.author.handle} · {day(review.publishedAt)}
              </span>
            </p>
          </div>
        </div>
      </Link>
    </Card>
  );
}
