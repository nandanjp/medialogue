import { useEffect, useState } from "react";
import { api } from "../api.ts";
import type { TitleDetail } from "../../../src/catalog/shared.ts";
import type { CommunityReview } from "../../../src/public/shared.ts";
import { ReviewCard } from "@/components/review-card.tsx";
import { Stars } from "@/components/stars.tsx";

/** A title's published reviews from everyone, with the average of their ratings. */
export function CommunityPanel({ title, myHandle }: { title: TitleDetail; myHandle: string | null }) {
  const [reviews, setReviews] = useState<CommunityReview[] | null>(null);

  useEffect(() => {
    api.titleReviews(title.kind, title.externalId).then(setReviews, () => setReviews([]));
  }, [title.kind, title.externalId]);

  if (reviews === null) return null;
  const rated = reviews.filter((r) => r.rating !== null);
  const average = rated.length === 0 ? null : Math.round((rated.reduce((n, r) => n + r.rating!, 0) / rated.length) * 2) / 2;

  return (
    <section className="mt-12">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-h3 text-ink">What people thought</h2>
        {average !== null && (
          <span className="flex items-center gap-1.5 text-sm text-ink-secondary">
            <Stars rating={average} />
            average of {rated.length} rating{rated.length === 1 ? "" : "s"} on medialogue
          </span>
        )}
      </div>
      {reviews.length === 0 ? (
        <p className="mt-3 text-ink-secondary">No one has published a review of this yet.</p>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {reviews.map((r) => (
            <li key={`${r.author.handle}:${r.season ?? ""}`}>
              <ReviewCard review={r} showTitle={false} mine={r.author.handle === myHandle} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
