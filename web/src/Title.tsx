import { useMemo, useState } from "react";
import { Layers, Sparkles, User, Users } from "lucide-react";
import { api, NotFound } from "./api.ts";
import { Link, personPath, seasonPath, searchPath, useCrumbs } from "./routing.ts";
import { tmdbImage, type CatalogKind, type TitleDetail, type TitleExtras } from "../../src/catalog/shared.ts";
import { LibraryPanel } from "@/components/library-panel.tsx";
import { Poster } from "@/components/poster.tsx";
import { CommunityPanel } from "@/components/community-panel.tsx";
import { ReviewsPanel } from "@/components/reviews-panel.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { useAddMany } from "@/components/add-many.tsx";
import { TitleRows } from "@/components/title-rows.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Badge, Button, IconTile, Image, Loading, Page, RankedList, RankedListSkeleton, Section, Skeleton } from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { formatCount, yearOf } from "@/lib/format.ts";
import { Failed, Missing } from "@/components/states.tsx";

/* A title's page (step 28): a hero over its still (poster, names, facts and
   genres), then where it stands in the library and its story, its seasons (each
   its own page, with episodes), its cast (each to their own page), reviews, who
   made it and its plain facts beside, and titles like it, to find the next thing. */

const CAST_FIRST = 12;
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
  useCrumbs([{ label: "Search", href: searchPath("") }, { label: title?.name ?? "…" }]);
  const similar = useMemo(() => extras.data?.similar.slice(0, SIMILAR_SHOWN) ?? [], [extras.data]);
  const many = useAddMany(similar);

  if (error instanceof NotFound)
    return <Missing title="TMDB has no such title" description="It may have been removed, or the link is wrong." href="/search" action="Search for it" />;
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
            <Cast extras={more} loading={extras.loading} isSeries={title.kind === "tv"} />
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
      {title.backdropPath !== null && <Image src={tmdbImage(title.backdropPath, "w1280")} alt="" className="absolute inset-0 h-full w-full rounded-none [&_img]:h-full [&_img]:object-cover" />}
      {/* Dark at the foot (and from a tablet, the left), where the words are. */}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 to-black/15 @3xl:bg-gradient-to-r @3xl:from-black/90 @3xl:via-black/60 @3xl:to-black/5" />
      <div className="relative flex flex-col gap-5 p-5 pt-28 sm:p-8 sm:pt-36 @3xl:flex-row @3xl:items-end @3xl:gap-8 @3xl:pt-32">
        <Poster path={title.posterPath} alt="" size="w342" className="w-28 shrink-0 shadow-popover @3xl:w-44" />
        <div className="grid min-w-0 gap-2.5">
          <h1 className="text-display text-on-media-ink [text-wrap:balance]">{title.name}</h1>
          {title.originalName !== title.name && (
            <p className="text-lead text-on-media-ink/75" lang={title.originalLanguage}>
              {title.originalName}
            </p>
          )}
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-on-media-ink/90">
            <TitleLabel title={title} size="sm" />
            {statusBadge(title)}
            <span className="tabular-nums">{facts(title).join(" · ")}</span>
          </p>
          {title.genres.length > 0 && (
            <ul aria-label="Genres" className="flex flex-wrap gap-1.5 pt-1">
              {title.genres.map((g) => (
                <li key={g}>
                  <Badge>{g}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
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

/** Who is in it: a dozen first, by billing, each to their own page; the rest on asking. */
function Cast({ extras, loading, isSeries }: { extras: TitleExtras | undefined; loading: boolean; isSeries: boolean }) {
  const [all, setAll] = useState(false);
  if (extras === undefined && !loading) return null;
  if (extras !== undefined && extras.cast.length === 0) return null;
  const shown = extras === undefined ? [] : all ? extras.cast : extras.cast.slice(0, CAST_FIRST);
  return (
    <Section title="Cast" icon={<IconTile icon={Users} color="orange" />}>
      {extras === undefined ? (
        <Loading label="Loading the cast" className="grid grid-cols-1 gap-4 @xl:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-12 rounded-full" />
              <div className="grid flex-1 gap-1.5">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </Loading>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-x-6 gap-y-1 @xl:grid-cols-2">
            {shown.map((c, i) => (
              <li key={c.id} className="min-w-0 animate-rise-in [animation-fill-mode:both]" style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}>
                <Link href={personPath(c.id)} className="-mx-2 flex items-center gap-3 rounded-control px-2 py-2 transition-colors hover:bg-tint-hover">
                  <span className="size-12 shrink-0 overflow-hidden rounded-full bg-tint-hover">
                    {c.profilePath === null ? (
                      <span className="grid size-full place-items-center text-ink-tertiary">
                        <User className="size-5" aria-hidden />
                      </span>
                    ) : (
                      <img src={tmdbImage(c.profilePath, "w185")} alt="" loading="lazy" className="size-full object-cover" />
                    )}
                  </span>
                  <span className="grid min-w-0">
                    <span className="truncate font-medium text-ink">{c.name}</span>
                    <span className="truncate text-sm text-ink-tertiary">
                      {c.character !== "" ? c.character : "—"}
                      {isSeries && c.episodes !== null && c.episodes > 0 && ` · ${formatCount(c.episodes, "episode")}`}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {!all && extras.cast.length > CAST_FIRST && (
            <Button variant="ghost" className="mt-3 text-ink-secondary" onClick={() => setAll(true)}>
              Show all {extras.cast.length}
            </Button>
          )}
        </>
      )}
    </Section>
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
