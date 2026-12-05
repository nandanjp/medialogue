import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { api } from "./api.ts";
import { Link, useCrumbs } from "./routing.ts";
import type { CommunityReview } from "../../src/public/shared.ts";
import { ReviewCard } from "@/components/review-card.tsx";
import { Button } from "@kujoforall/paper-ui";

/** Every published review on medialogue, newest first, a page at a time. */
export function CommunityReviews({ myHandle }: { myHandle: string | null }) {
  useCrumbs([{ label: "Discover", href: "/discover" }, { label: "Recent reviews" }]);
  const [reviews, setReviews] = useState<CommunityReview[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = (after: string | null) => {
    setLoading(true);
    api
      .recentReviews(after)
      .then((page) => {
        setReviews((prev) => [...(after === null ? [] : (prev ?? [])), ...page.reviews]);
        setNext(page.next);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  };

  useEffect(() => load(null), []);

  return (
    <div>
      <Link href="/discover" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-secondary hover:text-ink">
        <ArrowLeft className="size-4" />
        Discover
      </Link>
      <h1 className="text-title text-ink">Recent reviews</h1>
      <p className="mt-1 text-ink-secondary">What people on medialogue have published, newest first.</p>
      {error !== null && (
        <p role="alert" className="mt-6 text-sm text-danger">
          {error}
        </p>
      )}
      {reviews !== null && reviews.length === 0 && <p className="mt-10 text-ink-secondary">Nobody has published a review yet. Yours could be the first.</p>}
      {reviews !== null && reviews.length > 0 && (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 @4xl:grid-cols-3">
          {reviews.map((r) => (
            <li key={`${r.author.handle}:${r.title.kind}:${r.title.externalId}:${r.season ?? ""}`}>
              <ReviewCard review={r} mine={r.author.handle === myHandle} />
            </li>
          ))}
        </ul>
      )}
      {next !== null && (
        <div className="mt-10 flex justify-center">
          <Button onClick={() => load(next)} disabled={loading}>
            {loading ? "Loading" : "Show more"}
          </Button>
        </div>
      )}
    </div>
  );
}
