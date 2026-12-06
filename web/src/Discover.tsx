import { api } from "./api.ts";
import { browsePath, discoverPath, Link, useCrumbs } from "./routing.ts";
import { browseType, BROWSE_KIND_LABELS, BROWSE_KINDS, type BrowseFilters, type BrowseKind, type RowKey } from "../../src/discover/shared.ts";
import { ReviewCard } from "@/components/review-card.tsx";
import { PosterRow, PosterRowSkeleton } from "@/components/poster-row.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { Button, ErrorState, Page, PageHeader, Shelf, TabNav, TextLink } from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

/* Discover is the catalogue's front page (step 24). All: rows from the library, then
   what is airing and trending for everyone. A kind (K-dramas, Anime, Films…): its
   genres, then airing, top rated, popular and coming soon. Every row is a short
   taste with See all, which opens the whole list (Browse) at that slice. */

/** TMDB's Animation genre, the same id for series and films. */
const ANIMATION = 16;

/** Posters in a row: a taste, with See all for the rest. */
const TASTE = 12;
const RECENT_REVIEWS = 8;

/** The tabs: everything, then each kind; "series" (all TV) is All's to cover. */
const TABS: (BrowseKind | null)[] = [null, ...BROWSE_KINDS.filter((k) => k !== "series")];
const tabLabel = (kind: BrowseKind | null) => (kind === null ? "All" : BROWSE_KIND_LABELS[kind]);

const filters = (kind: BrowseKind, over: Partial<BrowseFilters> = {}): BrowseFilters => ({ kind, genres: [], from: null, to: null, airing: false, rating: null, sort: "popular", ...over });

/** All's shared rows. C-dramas airing and films in theatres are their kinds' tabs' (Airing now, Newest), so All stays short. */
const ALL_ROWS: RowKey[] = ["airing-kdrama", "airing-anime", "trending-tv", "trending-movie"];

/** Where each of the shared rows continues in the full list. */
const SEE_ALL: Record<RowKey, BrowseFilters> = {
  "airing-kdrama": filters("kdrama", { airing: true }),
  "airing-anime": filters("anime", { airing: true }),
  "airing-cdrama": filters("cdrama", { airing: true }),
  "trending-tv": filters("series"),
  "trending-movie": filters("film"),
  theatres: filters("film", { sort: "newest" }),
};

const seeAll = (href: string) => (
  <TextLink variant="action" asChild>
    <Link href={href}>See all</Link>
  </TextLink>
);

export function Discover({ kind, myHandle }: { kind: BrowseKind | null; myHandle: string | null }) {
  useCrumbs(kind === null ? [{ label: "Discover" }] : [{ label: "Discover", href: "/discover" }, { label: tabLabel(kind) }]);
  return (
    <Page>
      <PageHeader title="Discover" lead="The catalogue, by country and kind. See all opens the whole list, with filters." />
      <TabNav quiet label="Kinds" link={Link} current={kind ?? "all"} items={TABS.map((k) => ({ value: k ?? "all", label: tabLabel(k), href: discoverPath(k) }))} className="-mt-2 mb-8" />
      {/* Keyed, so a tab's rows start from their own loading shapes, not the last tab's. */}
      {kind === null ? <Everything key="all" myHandle={myHandle} /> : <OneKind key={kind} kind={kind} />}
      <TmdbCredit />
    </Page>
  );
}

/** All: your library's rows first, then the rows everyone shares, with people's reviews after the first two. */
function Everything({ myHandle }: { myHandle: string | null }) {
  const library = useLibraryKeys();
  const { data: rows, error, loading, reload } = useResource((signal) => api.discover(ALL_ROWS, signal), []);
  // Niceties beside the catalogue: if they cannot be had, they are simply not shown.
  const { data: forYou } = useResource((signal) => api.forYou(signal), []);
  const { data: reviews } = useResource((signal) => api.recentReviews(null, signal).then((page) => page.reviews.slice(0, RECENT_REVIEWS)), []);

  if (!loading && (error !== null || rows?.length === 0))
    return (
      <ErrorState
        title="The catalogue is unavailable right now"
        description="TMDB didn't answer. It's usually back in a moment."
        detail={error === null ? undefined : errorMessage(error)}
        action={<Button onClick={reload}>Try again</Button>}
      />
    );

  const shared = rows ?? [];
  return (
    <div className="grid gap-12">
      {(forYou ?? []).map((row) => (
        <PosterRow
          key={`${row.because.kind}:${row.because.externalId}`}
          title={`Because you${row.because.watching ? "'re watching" : " watched"} ${row.because.name}`}
          subtitle="Recommended from TMDB, less what's in your library"
          items={row.items.slice(0, TASTE)}
          inLibrary={library.has}
          onAdd={library.add}
        />
      ))}
      {rows === undefined ? (
        <>
          <PosterRowSkeleton />
          <PosterRowSkeleton />
        </>
      ) : (
        shared.slice(0, 2).map((row) => <PosterRow key={row.key} title={row.title} subtitle={row.subtitle} items={row.items.slice(0, TASTE)} action={seeAll(browsePath(SEE_ALL[row.key]))} inLibrary={library.has} onAdd={library.add} />)
      )}
      {reviews !== undefined && reviews.length > 0 && (
        <Shelf title="Recent reviews" description="What people on medialogue have published" action={seeAll("/discover/reviews")} itemClassName="w-72 sm:w-80">
          {reviews.map((r) => (
            <ReviewCard key={`${r.author.handle}:${r.title.kind}:${r.title.externalId}:${r.season ?? ""}`} review={r} mine={r.author.handle === myHandle} />
          ))}
        </Shelf>
      )}
      {shared.slice(2).map((row) => (
        <PosterRow key={row.key} title={row.title} subtitle={row.subtitle} items={row.items.slice(0, TASTE)} action={seeAll(browsePath(SEE_ALL[row.key]))} inLibrary={library.has} onAdd={library.add} />
      ))}
    </div>
  );
}

/** One kind: its genres to jump in by, then four slices of it. */
function OneKind({ kind }: { kind: BrowseKind }) {
  const tv = browseType(kind) === "tv";
  const { data: all } = useResource((signal) => api.genres(browseType(kind), signal), [kind]);
  // A kind that is animated (anime) or excludes it (the dramas) has no use for Animation; films and all series keep it.
  const genres = all?.filter((g) => g.id !== ANIMATION || kind === "film" || kind === "series");
  const slices: { title: string; subtitle: string; filters: BrowseFilters }[] = [
    kind === "anime"
      ? // Long-running shows (Doraemon) are always airing; a season is what started lately.
        { title: "This season", subtitle: "Airing now, and first aired since last year", filters: filters(kind, { airing: true, from: new Date().getFullYear() - 1 }) }
      : tv
        ? { title: "Airing now", subtitle: "With an episode in the last or next two weeks", filters: filters(kind, { airing: true }) }
        : { title: "Newest", subtitle: "Released most recently", filters: filters(kind, { sort: "newest" }) },
    { title: "Top rated", subtitle: "By TMDB's score, from enough votes to mean it", filters: filters(kind, { sort: "rating" }) },
    { title: "Most popular", subtitle: "Most watched on TMDB", filters: filters(kind) },
    { title: "Coming soon", subtitle: "Soonest first", filters: filters(kind, { sort: "upcoming" }) },
  ];
  return (
    <div className="grid gap-12">
      {genres !== undefined && genres.length > 0 && (
        <nav aria-label={`${BROWSE_KIND_LABELS[kind]} by genre`} className="-mt-4 flex flex-wrap gap-2">
          {genres.map((g) => (
            <Button key={g.id} asChild size="sm" variant="secondary">
              <Link href={browsePath(filters(kind, { genres: [g.id] }))}>{g.name}</Link>
            </Button>
          ))}
        </nav>
      )}
      {slices.map((s) => (
        <Slice key={s.title} {...s} />
      ))}
    </div>
  );
}

/** One slice of a kind: the first page of its full list, cut to a taste. Left out when it has nothing. */
function Slice({ title, subtitle, filters: f }: { title: string; subtitle: string; filters: BrowseFilters }) {
  const library = useLibraryKeys();
  const href = browsePath(f);
  const query = href.slice(href.indexOf("?") + 1);
  const { data, error, reload } = useResource((signal) => api.browse(query, 1, signal).then((page) => page.results.slice(0, TASTE)), [query]);
  if (error !== null)
    return <ErrorState compact title={`${title} couldn't be loaded`} detail={errorMessage(error)} action={<Button size="sm" onClick={reload}>Try again</Button>} />;
  if (data === undefined) return <PosterRowSkeleton />;
  if (data.length === 0) return null;
  return <PosterRow title={title} subtitle={subtitle} items={data} action={seeAll(href)} inLibrary={library.has} onAdd={library.add} />;
}
