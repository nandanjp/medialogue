import { SlidersHorizontal } from "lucide-react";
import { api } from "./api.ts";
import { browsePath, navigate, useCrumbs, Link } from "./routing.ts";
import { ReviewCard } from "@/components/review-card.tsx";
import { PosterRow, PosterRowSkeleton } from "@/components/poster-row.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { Button, ErrorState, Page, PageHeader, Section, TextLink } from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

/** As many reviews as fill two rows at the widest layout. */
const RECENT = 6;
const BROWSE = browsePath({ kind: "kdrama", genres: [], from: null, to: null, airing: false, rating: null, sort: "popular" });

export function Discover({ myHandle }: { myHandle: string | null }) {
  useCrumbs([{ label: "Discover" }]);
  const { data: rows, error, loading, reload } = useResource((signal) => api.discover(undefined, signal), []);
  // A nicety beside the catalogue: if they cannot be had, the section is simply not shown.
  const { data: recent } = useResource((signal) => api.recentReviews(null, signal).then((page) => page.reviews.slice(0, RECENT)), []);
  const library = useLibraryKeys();

  const unavailable = !loading && (error !== null || rows?.length === 0);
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
          <ErrorState title="The catalogue is unavailable right now" description="TMDB didn't answer. It's usually back in a moment." detail={error === null ? undefined : errorMessage(error)} action={<Button onClick={reload}>Try again</Button>} />
        ) : rows === undefined ? (
          <>
            <PosterRowSkeleton />
            <PosterRowSkeleton />
          </>
        ) : (
          rows.map((row) => <PosterRow key={row.key} title={row.title} subtitle={row.subtitle} items={row.items} inLibrary={library.has} onAdd={library.add} />)
        )}

        {recent !== undefined && recent.length > 0 && (
          <Section
            title="Recent reviews"
            description="What people on medialogue have published"
            aside={
              <TextLink variant="action" asChild><Link href="/discover/reviews">See all</Link></TextLink>
            }
          >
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
      {rows !== undefined && rows.length > 0 && <TmdbCredit />}
    </Page>
  );
}
