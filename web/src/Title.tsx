import { useMemo, useState } from "react";
import { Layers, Sparkles } from "lucide-react";
import { api, NotFound } from "./api.ts";
import { Link, personPath, seasonPath, useCrumbs } from "./routing.ts";
import { tmdbImage, type CatalogKind, type TitleDetail, type TitleExtras } from "../../src/catalog/shared.ts";
import { LibraryPanel } from "@/components/library-panel.tsx";
import { Poster } from "@/components/poster.tsx";
import { CommunityPanel } from "@/components/community-panel.tsx";
import { ReviewsPanel } from "@/components/reviews-panel.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { useAddMany } from "@/components/add-many.tsx";
import { CastList } from "@/components/cast-list.tsx";
import { TitleRows } from "@/components/title-rows.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Badge, IconTile, Loading, Skeleton, Image, Page, RankedList, RankedListSkeleton, Section, DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, FilterChip } from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { formatCount, yearOf } from "@/lib/format.ts";
import { Failed, Missing } from "@/components/states.tsx";
import { HeroStill } from "@/components/hero-still.tsx";

/* A title's page (step 28): a hero over its still (poster, names, facts and
   genres), then where it stands in the library and its story, its seasons (each
   its own page, with episodes), its cast (each to their own page), reviews, who
   made it and its plain facts beside, and titles like it, to find the next thing. */

const SIMILAR_SHOWN = 12;
const countryName = (code: string): string => new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;

function facts(t: TitleDetail): string[] {
  const out: string[] = [];
  const y = yearOf(t.releasedOn);
  if (y !== null) out.push(y);
  if (t.kind === "tv") {
    if (t.seasonCount !== null && t.seasonCount > 1) out.push(formatCount(t.seasonCount, "season"));
    if (t.episodeCount !== null) out.push(formatCount(t.episodeCount, "episode"));
    if (t.runtimeMinutes !== null) out.push(`${t.runtimeMinutes} min episodes`);
  } else if (t.runtimeMinutes !== null && t.runtimeMinutes > 0) {
    out.push(t.runtimeMinutes >= 60 ? `${Math.floor(t.runtimeMinutes / 60)}h ${t.runtimeMinutes % 60}m` : `${t.runtimeMinutes}m`);
  }
  return out;
}

/** Said only when it is news: a released film or an ended show needs no badge. */
function statusBadge(t: TitleDetail) {
  if (t.airing) return <Badge color="green">Airing</Badge>;
  if (t.status === "Canceled") return <Badge color="red">Cancelled</Badge>;
  if (t.kind === "movie" && t.status !== null && t.status !== "Released") return <Badge color="yellow">{t.status}</Badge>;
  return null;
}

export function Title({ kind, id, myHandle }: { kind: CatalogKind; id: number; myHandle: string | null }) {
  const { data: title, error, loading, reload } = useResource((signal) => api.title(kind, id, signal), [kind, id]);
  // Extras are their own request: the page stands without them, and they fill in as they come.
  const extras = useResource((signal) => api.titleExtras(kind, id, signal), [kind, id]);
  useCrumbs([{ label: "Catalogue", href: "/catalogue" }, { label: title?.name ?? "…" }]);
  const similar = useMemo(() => extras.data?.similar.slice(0, SIMILAR_SHOWN) ?? [], [extras.data]);
  const many = useAddMany(similar);

  if (error instanceof NotFound)
    return <Missing title="TMDB has no such title" description="It may have been removed, or the link is wrong." href="/catalogue" action="Search for it" />;
  if (error !== null) return <Failed title="This title couldn't be loaded" error={error} retry={reload} />;
  if (title === undefined || loading) return <TitleSkeleton />;
  const regular = title.seasons.filter((s) => s.number !== 0);
  const specials = title.seasons.find((s) => s.number === 0);
  const more = extras.data;
  return (
    <Page width="wide">
      <div className="grid gap-12">
        <Hero title={title} />
        <div className="grid gap-12 @5xl:grid-cols-[minmax(0,1fr)_18rem] @5xl:gap-x-14">
          <div className="grid min-w-0 content-start gap-12">
            <div className="grid gap-5">
              <LibraryPanel title={title} />
              {title.overview !== "" && <p className="max-w-[65ch] text-lead leading-relaxed text-ink">{title.overview}</p>}
            </div>
            {regular.length > 0 && (
              <Section title="Seasons" icon={<IconTile icon={Layers} color="blue" />}>
                <RankedList
                  label="Seasons"
                  numbered={false}
                  imageShape="poster"
                  link={Link}
                  items={[...regular, ...(specials === undefined ? [] : [specials])].map((s) => ({
                    key: String(s.number),
                    href: seasonPath(title.externalId, s.number),
                    title: s.name,
                    image: <Image src={s.posterPath === null ? null : tmdbImage(s.posterPath, "w185")} alt="" aspect={2 / 3} className="rounded-none" />,
                    meta: <span className="tabular-nums">{[formatCount(s.episodeCount, "episode"), yearOf(s.airDate)].filter((x) => x !== null).join(" · ")}</span>,
                  }))}
                />
              </Section>
            )}
            <Cast title={title} extras={more} loading={extras.loading} />
            <ReviewsPanel title={title} />
            <CommunityPanel title={title} myHandle={myHandle} />
          </div>
          <aside aria-label="About" className="grid content-start gap-8 @5xl:sticky @5xl:top-16 @5xl:self-start">
            <About title={title} extras={more} />
          </aside>
        </div>
        {(extras.loading || (more !== undefined && more.similar.length > 0)) && (
          <Section title="More like this" icon={<IconTile icon={Sparkles} color="purple" />} description="Recommended on TMDB for people who liked it" aside={similar.length > 1 ? many.button : undefined}>
            {more === undefined ? <RankedListSkeleton count={4} imageShape="wide" imageSize="lg" /> : <TitleRows label="More like this" items={similar} view="list" selection={many.selection} />}
          </Section>
        )}
        <TmdbCredit />
      </div>
      {many.bar}
    </Page>
  );
}

/** The title over its still: poster, names, label and facts, genres. Dark in both themes, as the featured title is. */
function Hero({ title }: { title: TitleDetail }) {
  return (
    <header className="dark relative isolate animate-rise-in overflow-hidden rounded-overlay bg-tint-hover shadow-edge">
      <HeroStill path={title.backdropPath} />
      {/* Dark at the foot (and from a tablet, the left), where the words are. */}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 to-black/15 @3xl:bg-gradient-to-r @3xl:from-black/90 @3xl:via-black/60 @3xl:to-black/5" />
      {/* From a tablet, dark at the foot too: words that reach past the left's shade stay legible over a bright still. */}
      <div aria-hidden className="absolute inset-0 hidden bg-gradient-to-t from-black/75 via-black/25 via-40% to-transparent @3xl:block" />
      {/* A phone has the poster small beside the names, the facts and genres across under both, so the
          hero leaves room below it on the first screen; from a tablet the poster is large beside everything.
          The first row takes any spare height, so the words sit at the foot, by the poster's. */}
      <div className="relative grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[1fr_auto_auto_auto_auto] items-end gap-x-4 gap-y-2 p-5 pt-28 sm:p-8 sm:pt-36 @3xl:gap-x-8 @3xl:gap-y-2.5 @3xl:pt-32">
        {/* Edged in light: on a darkened still its own dark edges otherwise melt into the picture. */}
        <Poster path={title.posterPath} alt="" size="w500" className="row-span-3 row-start-1 w-24 shrink-0 ring-1 ring-white/20 shadow-popover sm:w-32 @3xl:row-span-5 @3xl:w-56" />
        <h1 className="col-start-2 row-start-2 text-2xl leading-tight sm:text-4xl font-bold tracking-tight text-on-media-ink [text-wrap:balance] @3xl:text-display">{title.name}</h1>
        {title.originalName !== title.name && (
          <p className="col-start-2 row-start-3 text-base text-on-media-ink/75 [text-wrap:balance] @3xl:text-lead" lang={title.originalLanguage}>
            {title.originalName}
          </p>
        )}
        <p className="col-span-2 row-start-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-1 text-sm text-on-media-ink/90 @3xl:col-span-1 @3xl:col-start-2 @3xl:pt-0">
          <TitleLabel title={title} size="sm" />
          {statusBadge(title)}
          {/* Each fact kept whole, so a narrow hero breaks between them ("1,235 episodes", not "1,235 / episodes"). */}
          <span className="flex flex-wrap gap-x-1.5 tabular-nums">
            {facts(title).map((f, i) => (
              <span key={i} className="whitespace-nowrap">
                {i > 0 && "· "}
                {f}
              </span>
            ))}
          </span>
        </p>
        {title.genres.length > 0 && (
          <ul aria-label="Genres" className="col-span-2 row-start-5 flex flex-wrap gap-1.5 @3xl:col-span-1 @3xl:col-start-2 @3xl:pt-1">
            {title.genres.map((g) => (
              <li key={g}>
                <Badge>{g}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
  );
}

/** Beside the story on a wide screen, under it otherwise: who made it, and its plain facts. */
function About({ title, extras }: { title: TitleDetail; extras: TitleExtras | undefined }) {
  const rows: [string, string][] = [];
  if (title.status !== null) rows.push(["Status", title.status === "Canceled" ? "Cancelled" : title.status]);
  if (title.releasedOn !== null)
    rows.push([title.kind === "tv" ? "First aired" : "Released", new Date(`${title.releasedOn}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })]);
  if (title.originCountries.length > 0) rows.push(["Country", title.originCountries.map(countryName).join(", ")]);
  const language = title.originalLanguage === "" ? undefined : new Intl.DisplayNames(["en"], { type: "language" }).of(title.originalLanguage);
  if (language !== undefined) rows.push(["Language", language]);
  return (
    <>
      {extras !== undefined && extras.makers.length > 0 && (
        <div className="grid gap-3">
          <h2 className="text-caption font-medium uppercase tracking-wide text-ink-tertiary">Made by</h2>
          <ul className="grid gap-2">
            {extras.makers.map((m) => (
              <li key={m.id} className="text-sm">
                <Link href={personPath(m.id)} className="font-medium text-ink hover:underline">
                  {m.name}
                </Link>
                <span className="text-ink-tertiary"> · {m.job}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-3">
        <h2 className="text-caption font-medium uppercase tracking-wide text-ink-tertiary">Details</h2>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-tertiary">{k}</dt>
              <dd className="text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}

/**
 * The cast: the whole show's, or for a show of several seasons, one season's own,
 * chosen beside the heading: a season can have a cast all its own (Nirvana in
 * Fire's second), which the whole show's list buries.
 */
function Cast({ title, extras, loading }: { title: TitleDetail; extras: TitleExtras | undefined; loading: boolean }) {
  const seasons = title.seasons.filter((s) => s.number !== 0);
  const [season, setSeason] = useState<number | null>(null);
  const picked = useResource((signal) => (season === null ? Promise.resolve(undefined) : api.season(title.externalId, season, signal)), [title.externalId, season]);
  if (extras === undefined && !loading) return null;
  const cast = season === null ? extras?.cast : picked.data?.cast;
  const choose =
    seasons.length > 1 ? (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <FilterChip active={season !== null} aria-label={`Whose cast: ${season === null ? "all seasons" : (seasons.find((s) => s.number === season)?.name ?? `season ${season}`)}`}>
            {season === null ? "All seasons" : (seasons.find((s) => s.number === season)?.name ?? `Season ${season}`)}
          </FilterChip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={season === null ? "all" : String(season)} onValueChange={(v) => setSeason(v === "all" ? null : Number(v))}>
            <DropdownMenuRadioItem value="all">All seasons</DropdownMenuRadioItem>
            {seasons.map((s) => (
              <DropdownMenuRadioItem key={s.number} value={String(s.number)}>
                {s.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : undefined;
  return (
    // Keyed by the season, so a new cast plays in rather than swapping in place.
    <div key={season ?? "all"} className="animate-fade-in">
      <CastList cast={cast} isSeries={title.kind === "tv"} aside={choose} />
    </div>
  );
}

function TitleSkeleton() {
  return (
    <Page width="wide">
      <Loading label="Loading the title" className="grid gap-10">
        <Skeleton className="h-80 rounded-overlay" />
        <div className="grid gap-3">
          <Skeleton className="h-4 w-full max-w-xl" />
          <Skeleton className="h-4 w-4/5 max-w-lg" />
        </div>
      </Loading>
    </Page>
  );
}
