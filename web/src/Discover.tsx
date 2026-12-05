import { useCallback, useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { api } from "./api.ts";
import { browsePath, navigate, useCrumbs, Link } from "./routing.ts";
import type { DiscoverRow } from "../../src/discover/shared.ts";
import type { CommunityReview } from "../../src/public/shared.ts";
import { ReviewCard } from "@/components/review-card.tsx";
import { PosterRow, ShelfSkeleton } from "@/components/poster-row.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { Button, ErrorState, Page, PageHeader, Section, TextLink } from "@kujoforall/paper-ui";

/** As many reviews as fill two rows at the widest layout. */
const RECENT = 6;
const BROWSE = browsePath({ kind: "kdrama", genres: [], from: null, to: null, airing: false, rating: null, sort: "popular" });

export function Discover({ myHandle }: { myHandle: string | null }) {
  useCrumbs([{ label: "Discover" }]);
  const [rows, setRows] = useState<DiscoverRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<CommunityReview[] | null>(null);
  const library = useLibraryKeys();

  const load = useCallback(() => {
    setError(null);
    setRows(null);
    api.discover().then(setRows, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(() => {
    load();
    api.recentReviews(null).then((page) => setRecent(page.reviews.slice(0, RECENT)), () => setRecent([]));
  }, [load]);

  const unavailable = error !== null || (rows !== null && rows.length === 0);
  return (
    <Page>
      <PageHeader
        title="Discover"
        lead="What's airing and what people are watching. Press + to plan to watch it."
        actions={
          <Button onClick={() => navigate(BROWSE)}>
            <SlidersHorizontal />
            Browse with filters
          </Button>
        }
      />
      <div className="grid gap-12">
        {unavailable ? (
          <ErrorState title="The catalogue is unavailable right now" description="TMDB didn't answer. It's usually back in a moment." detail={error ?? undefined} action={<Button onClick={load}>Try again</Button>} />
        ) : rows === null ? (
          <>
            <ShelfSkeleton />
            <ShelfSkeleton />
          </>
        ) : (
          rows.map((row) => <PosterRow key={row.key} title={row.title} subtitle={row.subtitle} items={row.items} inLibrary={library.has} onAdd={library.add} />)
        )}

        {recent !== null && recent.length > 0 && (
          <Section
            title="Recent reviews"
            aside={
              <TextLink variant="action" asChild><Link href="/discover/reviews">See all</Link></TextLink>
            }
          >
            <p className="-mt-1 mb-3 text-sm text-ink-secondary">What people on medialogue have published</p>
            <ul className="grid gap-4 sm:grid-cols-2 @4xl:grid-cols-3">
              {recent.map((r) => (
                <li key={`${r.author.handle}:${r.title.kind}:${r.title.externalId}:${r.season ?? ""}`}>
                  <ReviewCard review={r} mine={r.author.handle === myHandle} />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
      {rows !== null && rows.length > 0 && <TmdbCredit />}
    </Page>
  );
}
