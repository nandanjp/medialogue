import { useState } from "react";
import { CalendarDays, Clapperboard, Flame, MessageSquareQuote, Radio, SlidersHorizontal, Sparkles, Trophy } from "lucide-react";
import { api } from "./api.ts";
import { browsePath, discoverPath, Link, navigate, reviewsFeedPath, useCrumbs } from "./routing.ts";
import { BROWSE_KIND_LABELS, type BrowseFilters, type BrowseKind, type RowKey } from "../../src/discover/shared.ts";
import type { SearchResult } from "../../src/catalog/shared.ts";
import { FeaturedTitle, FeaturedTitleSkeleton } from "@/components/featured-title.tsx";
import { CalendarDay } from "@/components/calendar-day.tsx";
import { KindChoice, kindLabel, useKindDraft } from "@/components/kind-choice.tsx";
import { ReviewCard } from "@/components/review-card.tsx";
import { TitleList } from "@/components/title-list.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import {
  Button,
  ErrorState,
  IconTile,
  Page,
  PageHeader,
  Section,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  TextLink,
} from "@kujoforall/paper-ui";
import { useMediaQuery } from "@kujoforall/paper-ui/hooks/use-media-query";
import { errorMessage } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

/* Discover is the catalogue's front page (step 24), read down the page. It opens on
   one title, large; then sections as cards, each a ranked list of a few titles with
   See all into the whole list (Browse), two or three side by side on a wide screen.
   What it covers is chosen in a sheet that slides in: a type, then a country (or
   series or films). */

/** Titles a list shows: enough to be worth reading, short enough to see several lists. */
const TASTE = 8;
const RECENT_REVIEWS = 3;
/** Titles in the list beside the featured one: few enough that the band stays wide, not tall, on a laptop's narrower column. */
const BESIDE = 6;

const filters = (kind: BrowseKind, over: Partial<BrowseFilters> = {}): BrowseFilters => ({ kind, genres: [], themes: [], from: null, to: null, airing: false, rating: null, sort: "popular", ...over });

/** All's shared lists: where each continues in the full list, and how its card looks. */
const ALL_ROWS: RowKey[] = ["airing-kdrama", "airing-anime", "trending-tv", "trending-movie"];
const SEE_ALL: Record<RowKey, BrowseFilters> = {
  "airing-kdrama": filters("kdrama", { airing: true }),
  "airing-anime": filters("anime", { airing: true }),
  "airing-cdrama": filters("cdrama", { airing: true }),
  "trending-tv": filters("series"),
  "trending-movie": filters("film"),
  theatres: filters("film", { sort: "newest" }),
};
const ROW_LOOK: Record<RowKey, Pick<Parameters<typeof TitleList>[0], "icon" | "color">> = {
  "airing-kdrama": { icon: Radio, color: "green" },
  "airing-anime": { icon: Radio, color: "green" },
  "airing-cdrama": { icon: Radio, color: "green" },
  "trending-tv": { icon: Flame, color: "orange" },
  "trending-movie": { icon: Flame, color: "orange" },
  theatres: { icon: Clapperboard, color: "orange" },
};

const seeAll = (href: string) => (
  <TextLink variant="action" asChild>
    <Link href={href}>See all</Link>
  </TextLink>
);

/* With no card around each list, the space between them is what parts them. */
/** Two lists side by side from a tablet (your library's). */
const PAIR = "grid gap-x-10 gap-y-12 @3xl:grid-cols-2";
/** Three lists side by side from a laptop; stacked below that, as three across a tablet are too narrow for a lead. */
const TRIO = "grid gap-x-10 gap-y-12 @5xl:grid-cols-3";
/** The featured title with its own list beside it, from a laptop: two thirds and one. */
const BAND = "grid gap-x-10 gap-y-12 @5xl:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)]";

export function Discover({ kind, myHandle }: { kind: BrowseKind | null; myHandle: string | null }) {
  useCrumbs(kind === null ? [{ label: "Discover" }] : [{ label: "Discover", href: "/discover" }, { label: BROWSE_KIND_LABELS[kind] }]);
  return (
    <Page>
      <PageHeader title="Discover" lead="What's airing, top rated and coming. See all opens the whole list." actions={<KindSheet kind={kind} />} />
      {/* Keyed, so a choice's lists start from their own loading shapes, not the last one's. */}
      {kind === null ? <Everything key="all" myHandle={myHandle} /> : <OneKind key={kind} kind={kind} myHandle={myHandle} />}
      <TmdbCredit />
    </Page>
  );
}

/** What Discover covers, chosen in a sheet: from the bottom on a phone, the side on a wider screen. */
function KindSheet({ kind }: { kind: BrowseKind | null }) {
  const phone = useMediaQuery("(max-width: 39.99rem)");
  const [open, setOpen] = useState(false);
  // A draft, so trying a type does not reload the page underneath; Show applies it.
  const draft = useKindDraft(kind, true);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) draft.reset();
      }}
    >
      <Button onClick={() => setOpen(true)}>
        <SlidersHorizontal />
        {kindLabel(kind)}
      </Button>
      <SheetContent side={phone ? "bottom" : "right"}>
        <SheetHeader>
          <SheetTitle>Show</SheetTitle>
          <SheetDescription>What Discover's lists are drawn from.</SheetDescription>
        </SheetHeader>
        <SheetBody className="grid content-start gap-6">
          <KindChoice draft={draft} everything />
        </SheetBody>
        <SheetFooter>
          <Button
            variant="primary"
            className="w-full sm:w-auto"
            onClick={() => {
              setOpen(false);
              if (draft.chosen !== kind) navigate(discoverPath(draft.chosen));
            }}
          >
            Show {kindLabel(draft.chosen)}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/** All: one title large, your library's lists, then what everyone is watching, and people's reviews. */
function Everything({ myHandle }: { myHandle: string | null }) {
  const library = useLibraryKeys();
  const { data: rows, error, loading, reload } = useResource((signal) => api.discover(ALL_ROWS, signal), []);
  // A nicety beside the catalogue: if it cannot be had, it is simply not shown.
  const { data: forYou } = useResource((signal) => api.forYou(signal), []);

  if (!loading && (error !== null || rows?.length === 0))
    return (
      <ErrorState
        title="The catalogue is unavailable right now"
        description="TMDB didn't answer. It's usually back in a moment."
        detail={error === null ? undefined : errorMessage(error)}
        action={<Button onClick={reload}>Try again</Button>}
      />
    );

  const shared = rows ?? ALL_ROWS.map((key) => ({ key, title: "", subtitle: "", items: undefined as SearchResult[] | undefined }));
  const [first, ...others] = shared;
  const sharedList = (row: (typeof shared)[number], leadsTheBand = false) => (
    <TitleList
      key={row.key}
      title={row.title}
      subtitle={row.subtitle}
      {...ROW_LOOK[row.key]}
      // The first list's #1 is the featured title; beside it, the list goes on from #2, as rows only.
      items={leadsTheBand ? row.items?.slice(1, BESIDE + 1) : row.items?.slice(0, TASTE)}
      from={leadsTheBand ? 2 : 1}
      leads={!leadsTheBand}
      action={seeAll(browsePath(SEE_ALL[row.key]))}
      inLibrary={library.has}
      onAdd={library.add}
    />
  );
  return (
    <div className="grid gap-14">
      <div className={BAND}>
        {first?.items === undefined ? <FeaturedTitleSkeleton /> : first.items[0] !== undefined && <FeaturedTitle item={first.items[0]} eyebrow={`#1 · ${first.title}`} inLibrary={library.has} onAdd={library.add} />}
        {first !== undefined && sharedList(first, true)}
      </div>
      {forYou !== undefined && forYou.length > 0 && (
        <div className={PAIR}>
          {forYou.map((row) => (
            <TitleList
              key={`${row.because.kind}:${row.because.externalId}`}
              title={`Because you${row.because.watching ? "'re watching" : " watched"} ${row.because.name}`}
              subtitle="Recommended on TMDB, less what's in your library"
              icon={Sparkles}
              color="purple"
              items={row.items.slice(0, TASTE)}
              // Recommendations have no order, so no #1 to draw large: rows only.
              numbered={false}
              leads={false}
              inLibrary={library.has}
              onAdd={library.add}
            />
          ))}
        </div>
      )}
      <div className={TRIO}>{others.map((row) => sharedList(row))}</div>
      <RecentReviews kind={null} myHandle={myHandle} />
    </div>
  );
}

/** People's newest published reviews, of everything or of one kind, with See all; left out when there are none (or they cannot be had). */
function RecentReviews({ kind, myHandle }: { kind: BrowseKind | null; myHandle: string | null }) {
  const { data: reviews } = useResource((signal) => api.recentReviews(null, signal, kind).then((page) => page.reviews.slice(0, RECENT_REVIEWS)), [kind]);
  if (reviews === undefined || reviews.length === 0) return null;
  return (
    <Section
      title={kind === null ? "Recent reviews" : `Reviews of ${BROWSE_KIND_LABELS[kind]}`}
      description="What people on medialogue have published"
      icon={<IconTile icon={MessageSquareQuote} color="pink" />}
      aside={seeAll(reviewsFeedPath(kind))}
    >
      <ul className="grid gap-4 @3xl:grid-cols-2 @6xl:grid-cols-3">
        {reviews.map((r) => (
          <li key={`${r.author.handle}:${r.title.kind}:${r.title.externalId}:${r.season ?? ""}`}>
            <ReviewCard review={r} mine={r.author.handle === myHandle} />
          </li>
        ))}
      </ul>
    </Section>
  );
}


type SliceSpec = { title: string; subtitle: string; filters: BrowseFilters; look: Pick<Parameters<typeof TitleList>[0], "icon" | "color">; coming?: boolean };

/** One kind: its first list's top title large, then four lists of it, each a slice of its full list. */
function OneKind({ kind, myHandle }: { kind: BrowseKind; myHandle: string | null }) {
  const library = useLibraryKeys();
  const film = kind === "film" || kind === "anime-film";
  const slices: SliceSpec[] = [
    kind === "anime"
      ? // Long-running shows (Doraemon) are always airing; a season is what started lately.
        { title: "This season", subtitle: "Airing now, first aired since last year", filters: filters(kind, { airing: true, from: new Date().getFullYear() - 1 }), look: { icon: Radio, color: "green" } }
      : film
        ? { title: "Newest", subtitle: "Released most recently", filters: filters(kind, { sort: "newest" }), look: { icon: Sparkles, color: "green" } }
        : { title: "Airing now", subtitle: "An episode in the last or next two weeks", filters: filters(kind, { airing: true }), look: { icon: Radio, color: "green" } },
    { title: "Top rated", subtitle: "By TMDB's score, from enough votes to mean it", filters: filters(kind, { sort: "rating" }), look: { icon: Trophy, color: "yellow" } },
    { title: "Most popular", subtitle: "Most watched on TMDB", filters: filters(kind), look: { icon: Flame, color: "orange" } },
    { title: "Coming soon", subtitle: "Soonest first", filters: filters(kind, { sort: "upcoming" }), look: { icon: CalendarDays, color: "blue" }, coming: true },
  ];
  // The first list is fetched here, so its top title can lead the page without asking twice.
  const first = useSlice(slices[0]!.filters);
  const lead = first.data?.[0];
  return (
    <div className="grid gap-14">
      <div className={BAND}>
        {first.data === undefined ? <FeaturedTitleSkeleton /> : lead !== undefined && <FeaturedTitle item={lead} eyebrow={`#1 · ${slices[0]!.title}`} inLibrary={library.has} onAdd={library.add} />}
        <SliceList {...slices[0]!} loaded={first} afterFeatured />
      </div>
      <div className={TRIO}>
        {slices.slice(1).map((s) => (
          <Slice key={s.title} {...s} />
        ))}
      </div>
      <RecentReviews kind={kind} myHandle={myHandle} />
    </div>
  );
}

function useSlice(f: BrowseFilters) {
  const href = browsePath(f);
  const query = href.slice(href.indexOf("?") + 1);
  // One more than a list shows, for the first list, whose #1 leads the page.
  return useResource((signal) => api.browse(query, 1, signal).then((page) => page.results.slice(0, TASTE + 1)), [query]);
}

/** One slice of a kind: the first page of its full list, cut to a few. */
function Slice(spec: SliceSpec) {
  return <SliceList {...spec} loaded={useSlice(spec.filters)} />;
}

/** A slice once asked for: its list, a failure with a retry, or nothing when it is empty. */
function SliceList({ title, subtitle, filters: f, look, coming = false, loaded, afterFeatured = false }: SliceSpec & { loaded: ReturnType<typeof useSlice>; /** Its #1 is the featured title above: go on from #2. */ afterFeatured?: boolean }) {
  const library = useLibraryKeys();
  const { data, error, reload } = loaded;
  if (error !== null)
    return <ErrorState compact title={`${title} couldn't be loaded`} detail={errorMessage(error)} action={<Button size="sm" onClick={reload}>Try again</Button>} />;
  if (data !== undefined && data.length === 0) return null;
  return (
    <TitleList
      title={title}
      subtitle={subtitle}
      {...look}
      items={afterFeatured ? data?.slice(1, BESIDE + 1) : data?.slice(0, TASTE)}
      from={afterFeatured ? 2 : 1}
      // Beside the featured title, which is its lead already, it is rows only.
      leads={!afterFeatured}
      action={seeAll(browsePath(f))}
      // Coming soon is ordered by date, so the date stands where the number would.
      marker={coming ? (item) => <CalendarDay date={item.firstAired} /> : undefined}
      inLibrary={library.has}
      onAdd={library.add}
    />
  );
}
