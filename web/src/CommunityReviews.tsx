import { useCallback, useEffect, useState } from "react";
import { PenLine } from "lucide-react";
import { api } from "./api.ts";
import { discoverPath, navigate, useCrumbs } from "./routing.ts";
import { BROWSE_KIND_LABELS, type BrowseKind } from "../../src/discover/shared.ts";
import type { CommunityReview } from "../../src/public/shared.ts";
import { ReviewCard } from "@/components/review-card.tsx";
import { Button, EmptyState, ErrorState, LoadMore, Loading, Page, PageHeader, Skeleton } from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";

/** Every published review on medialogue (or of one kind, from that kind's Discover), newest first, a page at a time. */
export function CommunityReviews({ kind, myHandle }: { kind: BrowseKind | null; myHandle: string | null }) {
  const heading = kind === null ? "Recent reviews" : `Reviews of ${BROWSE_KIND_LABELS[kind]}`;
  useCrumbs(kind === null ? [{ label: "Discover", href: "/discover" }, { label: heading }] : [{ label: "Discover", href: "/discover" }, { label: BROWSE_KIND_LABELS[kind], href: discoverPath(kind) }, { label: "Reviews" }]);
  const [reviews, setReviews] = useState<CommunityReview[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((after: string | null) => {
    setLoading(true);
    setError(null);
    api
      .recentReviews(after, undefined, kind)
      .then((page) => {
        setReviews((prev) => [...(after === null ? [] : (prev ?? [])), ...page.reviews]);
        setNext(page.next);
      })
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [kind]);
  useEffect(() => load(null), [load]);

  return (
    <Page>
      <PageHeader title={heading} lead="What people on medialogue have published, newest first." />
      {error !== null && reviews === null ? (
        <ErrorState title="Reviews could not be loaded" detail={error} action={<Button onClick={() => load(null)}>Try again</Button>} />
      ) : reviews === null ? (
        <Loading label="Loading reviews" className="grid gap-4 sm:grid-cols-2 @4xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </Loading>
      ) : reviews.length === 0 ? (
        <EmptyState icon={PenLine} title="No one has published a review yet" description="Yours could be the first: write one, then make it public." action={<Button onClick={() => navigate("/reviews")}>Your reviews</Button>} />
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 @4xl:grid-cols-3">
            {reviews.map((r) => (
              <li key={`${r.author.handle}:${r.title.kind}:${r.title.externalId}:${r.season ?? ""}`}>
                <ReviewCard review={r} mine={r.author.handle === myHandle} />
              </li>
            ))}
          </ul>
          {error !== null && <ErrorState compact className="mt-6" title="The next page could not be loaded" detail={error} action={<Button onClick={() => load(next)}>Try again</Button>} />}
          <LoadMore className="mt-8" onLoad={() => load(next)} loading={loading} hasMore={next !== null} label="Show more" endText="That's every review." />
        </>
      )}
    </Page>
  );
}
