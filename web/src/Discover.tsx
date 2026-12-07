import { api } from "./api.ts";
import { browsePath, discoverPath, Link, navigate, useCrumbs } from "./routing.ts";
import { BROWSE_KIND_LABELS, type BrowseFilters, type BrowseKind, type RowKey } from "../../src/discover/shared.ts";
import type { SearchResult } from "../../src/catalog/shared.ts";
import { ReviewCard } from "@/components/review-card.tsx";
import { TitleList } from "@/components/title-list.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { Button, ErrorState, Heading, Page, PageHeader, Segmented, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Text, TextLink } from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

/* Discover is the catalogue's front page (step 24), read down the page: each section
   a ranked list of a few titles with See all into the whole list (Browse), two or
   three side by side on a wide screen. What it covers is chosen in two steps, a
   group (All, Dramas, Anime, Films) and, for dramas and anime, which ones. */

/** Titles a list shows: enough to be worth reading, short enough to see several lists. */
const TASTE = 8;
const RECENT_REVIEWS = 3;

type Group = "all" | "dramas" | "anime" | "films";
const GROUPS: { value: Group; label: string }[] = [
  { value: "all", label: "All" },
  { value: "dramas", label: "Dramas" },
  { value: "anime", label: "Anime" },
  { value: "films", label: "Films" },
];
/** Each group's kinds, the first its default; a group of one needs no second choice. */
const GROUP_KINDS: Record<Exclude<Group, "all">, { kind: BrowseKind; label: string }[]> = {
  dramas: [
    { kind: "kdrama", label: "Korea" },
    { kind: "cdrama", label: "China" },
    { kind: "jdrama", label: "Japan" },
    { kind: "thai", label: "Thailand" },
  ],
  anime: [
    { kind: "anime", label: "Series" },
    { kind: "anime-film", label: "Films" },
  ],
  films: [{ kind: "film", label: "Films" }],
};
const groupOf = (kind: BrowseKind | null): Group =>
  kind === null || kind === "series" ? "all" : (Object.keys(GROUP_KINDS) as Exclude<Group, "all">[]).find((g) => GROUP_KINDS[g].some((k) => k.kind === kind))!;

const filters = (kind: BrowseKind, over: Partial<BrowseFilters> = {}): BrowseFilters => ({ kind, genres: [], from: null, to: null, airing: false, rating: null, sort: "popular", ...over });

/** All's shared lists, and where each continues in the full list. */
const ALL_ROWS: RowKey[] = ["airing-kdrama", "airing-anime", "trending-tv", "trending-movie"];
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

/** Lists side by side: two from a tablet, three on a wide screen. */
const LISTS = "grid gap-x-10 gap-y-12 @3xl:grid-cols-2 @6xl:grid-cols-3";

export function Discover({ kind, myHandle }: { kind: BrowseKind | null; myHandle: string | null }) {
  const group = groupOf(kind);
  useCrumbs(kind === null ? [{ label: "Discover" }] : [{ label: "Discover", href: "/discover" }, { label: BROWSE_KIND_LABELS[kind] }]);
  const which = group === "all" ? [] : GROUP_KINDS[group];
  return (
    <Page>
      <PageHeader title="Discover" lead="What's airing, top rated and coming, read down the page. See all opens the whole list, with filters." />
      <div className="-mt-2 mb-10 flex flex-wrap items-center gap-2">
        <Segmented label="Show" options={GROUPS} value={group} onChange={(g) => navigate(discoverPath(g === "all" ? null : GROUP_KINDS[g][0]!.kind))} size="md" />
        {which.length > 1 && kind !== null && (
          <Select value={kind} onValueChange={(k) => navigate(discoverPath(k as BrowseKind))}>
            <SelectTrigger aria-label={group === "dramas" ? "Country" : "Series or films"} className="w-auto min-w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {which.map((k) => (
                <SelectItem key={k.kind} value={k.kind}>
                  {k.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {/* Keyed, so a choice's lists start from their own loading shapes, not the last one's. */}
      {kind === null ? <Everything key="all" myHandle={myHandle} /> : <OneKind key={kind} kind={kind} />}
      <TmdbCredit />
    </Page>
  );
}

/** All: your library's lists first, then what everyone is watching, and people's reviews. */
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

  return (
    <div className="grid gap-14">
      {forYou !== undefined && forYou.length > 0 && (
        <div className={LISTS}>
          {forYou.map((row) => (
            <TitleList
              key={`${row.because.kind}:${row.because.externalId}`}
              title={`Because you${row.because.watching ? "'re watching" : " watched"} ${row.because.name}`}
              subtitle="Recommended on TMDB, less what's in your library"
              items={row.items.slice(0, TASTE)}
              numbered={false}
              inLibrary={library.has}
              onAdd={library.add}
            />
          ))}
        </div>
      )}
      <div className={LISTS}>
        {(rows ?? ALL_ROWS.map((key) => ({ key, title: "", subtitle: "", items: undefined as SearchResult[] | undefined }))).map((row) => (
          <TitleList
            key={row.key}
            title={row.title}
            subtitle={row.subtitle}
            items={row.items?.slice(0, TASTE)}
            action={seeAll(browsePath(SEE_ALL[row.key]))}
            inLibrary={library.has}
            onAdd={library.add}
          />
        ))}
      </div>
      {reviews !== undefined && reviews.length > 0 && (
        <section>
          <div className="mb-3 flex items-start justify-between gap-4">
            <div>
              <Heading level={2} className="text-lead">
                Recent reviews
              </Heading>
              <Text tone="secondary" size="sm">
                What people on medialogue have published
              </Text>
            </div>
            <div className="shrink-0 pt-1">{seeAll("/discover/reviews")}</div>
          </div>
          <ul className="grid gap-4 @3xl:grid-cols-2 @6xl:grid-cols-3">
            {reviews.map((r) => (
              <li key={`${r.author.handle}:${r.title.kind}:${r.title.externalId}:${r.season ?? ""}`}>
                <ReviewCard review={r} mine={r.author.handle === myHandle} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** A coming title's day as a small calendar leaf, the month over the day, to fit where a number would stand. */
function CalendarDay({ date }: { date: string | null }) {
  if (date === null) return <span className="text-micro uppercase tracking-wide">TBA</span>;
  const day = new Date(`${date}T00:00:00`);
  return (
    <span className="flex flex-col items-center leading-none" aria-label={day.toLocaleDateString(undefined, { day: "numeric", month: "long" })}>
      <span className="text-micro font-medium uppercase tracking-wide" aria-hidden>
        {day.toLocaleDateString(undefined, { month: "short" })}
      </span>
      <span className="mt-0.5 text-body font-semibold text-ink tabular-nums" aria-hidden>
        {day.getDate()}
      </span>
    </span>
  );
}

/** One kind: four lists of it, each a slice of its full list. */
function OneKind({ kind }: { kind: BrowseKind }) {
  const film = kind === "film" || kind === "anime-film";
  const slices: { title: string; subtitle: string; filters: BrowseFilters; coming?: boolean }[] = [
    kind === "anime"
      ? // Long-running shows (Doraemon) are always airing; a season is what started lately.
        { title: "This season", subtitle: "Airing now, first aired since last year", filters: filters(kind, { airing: true, from: new Date().getFullYear() - 1 }) }
      : film
        ? { title: "Newest", subtitle: "Released most recently", filters: filters(kind, { sort: "newest" }) }
        : { title: "Airing now", subtitle: "An episode in the last or next two weeks", filters: filters(kind, { airing: true }) },
    { title: "Top rated", subtitle: "By TMDB's score, from enough votes to mean it", filters: filters(kind, { sort: "rating" }) },
    { title: "Most popular", subtitle: "Most watched on TMDB", filters: filters(kind) },
    { title: "Coming soon", subtitle: "Soonest first", filters: filters(kind, { sort: "upcoming" }), coming: true },
  ];
  return (
    <div className={LISTS}>
      {slices.map((s) => (
        <Slice key={s.title} {...s} />
      ))}
    </div>
  );
}

/** One slice of a kind: the first page of its full list, cut to a few. Left out when it has nothing. */
function Slice({ title, subtitle, filters: f, coming = false }: { title: string; subtitle: string; filters: BrowseFilters; coming?: boolean }) {
  const library = useLibraryKeys();
  const href = browsePath(f);
  const query = href.slice(href.indexOf("?") + 1);
  const { data, error, reload } = useResource((signal) => api.browse(query, 1, signal).then((page) => page.results.slice(0, TASTE)), [query]);
  if (error !== null)
    return <ErrorState compact title={`${title} couldn't be loaded`} detail={errorMessage(error)} action={<Button size="sm" onClick={reload}>Try again</Button>} />;
  if (data !== undefined && data.length === 0) return null;
  return (
    <TitleList
      title={title}
      subtitle={subtitle}
      items={data}
      action={seeAll(href)}
      // Coming soon is ordered by date, so the date stands where the number would.
      marker={coming ? (item) => <CalendarDay date={item.firstAired} /> : undefined}
      inLibrary={library.has}
      onAdd={library.add}
    />
  );
}
