import { useEffect, useState } from "react";
import { api } from "./api.ts";
import { SlidersHorizontal } from "lucide-react";
import { browsePath, Link, useCrumbs } from "./routing.ts";
import { Button } from "@kujoforall/paper-ui";
import type { DiscoverRow } from "../../src/discover/shared.ts";
import type { CommunityReview } from "../../src/public/shared.ts";
import { ReviewCard } from "@/components/review-card.tsx";
import { PosterRow } from "@/components/poster-row.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";

/** As many reviews as fill two rows at the widest layout. */
const RECENT = 6;

export function Discover({ myHandle }: { myHandle: string | null }) {
  useCrumbs([{ label: "Discover" }]);
  const [rows, setRows] = useState<DiscoverRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const library = useLibraryKeys();
  const [recent, setRecent] = useState<CommunityReview[] | null>(null);

  useEffect(() => {
    api.discover().then(setRows, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    api.recentReviews(null).then((page) => setRecent(page.reviews.slice(0, RECENT)), () => setRecent([]));
  }, []);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-title text-ink">Discover</h1>
          <p className="mt-1 text-ink-secondary">What's airing and what people are watching. Press + to plan to watch it.</p>
        </div>
        <Button asChild>
          <Link href={browsePath({ kind: "kdrama", genres: [], from: null, to: null, airing: false, rating: null, sort: "popular" })}>
            <SlidersHorizontal />
            Browse with filters
          </Link>
        </Button>
      </div>
      {error !== null && (
        <p role="alert" className="mt-6 text-sm text-danger">
          {error}
        </p>
      )}
      {rows !== null && rows.length === 0 && <p className="mt-10 text-ink-secondary">The catalogue is unavailable right now. Try again shortly.</p>}
      <div className="mt-10">
        {rows?.map((row) => (
          <PosterRow key={row.key} title={row.title} subtitle={row.subtitle} items={row.items} inLibrary={library.has} onAdd={library.add} />
        ))}
      </div>
      {recent !== null && recent.length > 0 && (
        <section className="mt-12">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-h3 text-ink">Recent reviews</h2>
              <p className="mt-0.5 text-sm text-ink-secondary">What people on medialogue have published</p>
            </div>
            <Link href="/discover/reviews" className="text-sm text-ink-secondary hover:text-ink">
              See all →
            </Link>
          </div>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 @4xl:grid-cols-3">
            {recent.map((r) => (
              <li key={`${r.author.handle}:${r.title.kind}:${r.title.externalId}:${r.season ?? ""}`}>
                <ReviewCard review={r} mine={r.author.handle === myHandle} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {rows !== null && rows.length > 0 && <TmdbCredit />}
    </div>
  );
}
