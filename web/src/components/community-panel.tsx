import { api } from "../api.ts";
import type { TitleDetail } from "../../../src/catalog/shared.ts";
import { ReviewCard } from "@/components/review-card.tsx";
import { Button, ErrorState, Rating, Section } from "@kujoforall/paper-ui";
import { errorMessage, formatCount } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

/** A title's published reviews from everyone, with the average of their ratings. */
export function CommunityPanel({ title, myHandle }: { title: TitleDetail; myHandle: string | null }) {
  const { data: reviews, error: failed, reload: load } = useResource((signal) => api.titleReviews(title.kind, title.externalId, signal), [title.kind, title.externalId]);
  if (failed !== null)
    return (
      <Section title="What people thought">
        <ErrorState compact title="Reviews from others couldn't be loaded" detail={errorMessage(failed)} action={<Button size="sm" onClick={load}>Try again</Button>} />
      </Section>
    );
  if (reviews === undefined) return null;
  const rated = reviews.filter((r) => r.rating !== null);
  const average = rated.length === 0 ? null : Math.round((rated.reduce((n, r) => n + r.rating!, 0) / rated.length) * 2) / 2;

  return (
    <Section
      title="What people thought"
      aside={
        average !== null && (
          <span className="flex items-center gap-1.5 text-sm text-ink-secondary">
            <Rating value={average} step={0.5} readOnly size="sm" label={`${average} out of 5 stars`} />
            average of {formatCount(rated.length, "rating")} on medialogue
          </span>
        )
      }
    >
      {reviews.length === 0 ? (
        <p className="text-ink-secondary">No one has published a review of this yet.</p>
      ) : (
        <ul className="mt-2 grid gap-3 sm:grid-cols-2">
          {reviews.map((r) => (
            <li key={`${r.author.handle}:${r.season ?? ""}`}>
              <ReviewCard review={r} showTitle={false} mine={r.author.handle === myHandle} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
