import { useState } from "react";
import { Check, Layers, ListVideo, PenLine, Play, Star } from "lucide-react";
import { api, NotFound } from "./api.ts";
import { Link, navigate, reviewPath, seasonPath, titlePath, useCrumbs } from "./routing.ts";
import { tmdbImage, type Episode, type SeasonDetail, type TitleDetail } from "../../src/catalog/shared.ts";
import { formatProgress, type LibraryEntry, type Progress } from "../../src/library/shared.ts";
import { CastList } from "@/components/cast-list.tsx";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Badge, Button, IconTile, Image, Loading, Page, ProgressBar, RankedList, RankedListSkeleton, Section, Skeleton, useToast } from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { errorMessage, formatCount, yearOf } from "@/lib/format.ts";
import { Failed, Missing } from "@/components/states.tsx";
import { HeroStill } from "@/components/hero-still.tsx";

/* One season of a series (step 28), in the title page's manner: a hero over the
   show's still with the season's poster and facts; its story and every episode
   (still, date, length, score, story; the watched ones ticked); and beside them,
   how far you are in it with the next episode a press away, a review of just
   this season, its plain facts, and the show's other seasons. */

const longDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const watched = (progress: Progress | null, season: number, episode: number) =>
  progress !== null && (season < progress.season || (season === progress.season && episode <= progress.episode));
const mean = (xs: number[]) => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);

export function Season({ id, season }: { id: number; season: number }) {
  const show = useResource((signal) => api.title("tv", id, signal), [id]);
  const detail = useResource((signal) => api.season(id, season, signal), [id, season]);
  const entry = useResource((signal) => api.entry("tv", id, signal), [id]);
  const name = show.data?.name;
  useCrumbs([{ label: "Catalogue", href: "/catalogue" }, { label: name ?? "…", href: titlePath("tv", id) }, { label: detail.data?.name ?? `Season ${season}` }]);

  if (detail.error instanceof NotFound || show.error instanceof NotFound)
    return <Missing title="TMDB has no such season" description="The show may have fewer seasons, or the link is wrong." href={titlePath("tv", id)} action="Back to the show" />;
  const error = detail.error ?? show.error;
  if (error !== null) return <Failed title="This season couldn't be loaded" error={error} retry={detail.reload} />;
  const s = detail.data;
  const t = show.data;
  if (s === undefined || t === undefined) return <SeasonSkeleton />;

  const progress = entry.data?.progress ?? null;
  const seen = s.episodes.filter((e) => watched(progress, season, e.number)).length;
  return (
    <Page width="wide">
      <div className="grid gap-12">
        <Hero show={t} season={s} seen={seen} />
        <div className="grid gap-12 @5xl:grid-cols-[minmax(0,1fr)_18rem] @5xl:gap-x-14">
          <div className="grid min-w-0 content-start gap-10">
            {s.overview !== "" && <p className="max-w-[65ch] text-lead leading-relaxed text-ink">{s.overview}</p>}
            <Section title="Episodes" icon={<IconTile icon={ListVideo} color="blue" />} description={formatCount(s.episodes.length, "episode")}>
              {s.episodes.length === 0 ? (
                <p className="text-ink-secondary">TMDB lists no episodes for this season yet.</p>
              ) : (
                <RankedList
                  label="Episodes"
                  imageShape="wide"
                  imageSize="lg"
                  items={s.episodes.map((e) => ({
                    key: String(e.number),
                    marker: e.number,
                    title: e.name !== "" ? e.name : `Episode ${e.number}`,
                    image: <Image src={e.stillPath === null ? null : tmdbImage(e.stillPath, "w300")} alt="" aspect={16 / 9} loading="lazy" className="rounded-none" />,
                    meta: <EpisodeFacts episode={e} />,
                    trailing: watched(progress, season, e.number) ? (
                      <span className="flex items-center gap-1 text-caption text-ink-tertiary" aria-label="Watched">
                        <Check className="size-4 text-tag-green-ink" aria-hidden />
                        <span className="max-sm:hidden">Watched</span>
                      </span>
                    ) : undefined,
                  }))}
                />
              )}
            </Section>
            {/* This season's own: a show can change its whole cast between seasons. */}
            {s.cast.length > 0 && <CastList cast={s.cast} isSeries />}
          </div>
          {/* Beside the episodes on a wide screen; above them otherwise, side by side, rather than after a season's worth of rows. */}
          <aside aria-label="About this season" className="order-first grid content-start gap-8 @xl:grid-cols-2 @5xl:order-none @5xl:sticky @5xl:top-16 @5xl:grid-cols-1 @5xl:self-start">
            <YourSeason show={t} season={s} entry={entry.data ?? null} seen={seen} onEntry={(e) => entry.setData(e)} />
            <Details season={s} />
            <OtherSeasons show={t} current={season} />
          </aside>
        </div>
        <TmdbCredit />
      </div>
    </Page>
  );
}

/** The season over the show's still: its poster, the show's name, its own, and its facts. Dark in both themes, as the title's is. */
function Hero({ show, season: s, seen }: { show: TitleDetail; season: SeasonDetail; seen: number }) {
  return (
    <header className="dark relative isolate animate-rise-in overflow-hidden rounded-overlay bg-tint-hover shadow-edge">
      <HeroStill path={show.backdropPath} />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 to-black/15 @3xl:bg-gradient-to-r @3xl:from-black/90 @3xl:via-black/60 @3xl:to-black/5" />
      {/* From a tablet, dark at the foot too: words that reach past the left's shade stay legible over a bright still. */}
      <div aria-hidden className="absolute inset-0 hidden bg-gradient-to-t from-black/75 via-black/25 via-40% to-transparent @3xl:block" />
      <div className="relative flex flex-col gap-5 p-5 pt-24 sm:p-8 sm:pt-32 @3xl:flex-row @3xl:items-end @3xl:gap-8 @3xl:pt-28">
        <Poster path={s.posterPath ?? show.posterPath} alt="" size="w500" className="w-36 shrink-0 ring-1 ring-white/20 shadow-popover @3xl:w-52" />
        <div className="grid min-w-0 gap-2.5">
          <Link href={titlePath("tv", show.externalId)} className="text-sm font-medium text-on-media-ink/80 hover:text-on-media-ink hover:underline">
            {show.name}
          </Link>
          <h1 className="text-display text-on-media-ink [text-wrap:balance]">{s.name}</h1>
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-on-media-ink/90">
            <TitleLabel title={show} size="sm" />
            <span className="tabular-nums">{[yearOf(s.airDate), formatCount(s.episodes.length, "episode")].filter((x) => x !== null).join(" · ")}</span>
            {seen > 0 && (
              <Badge color={seen === s.episodes.length ? "green" : "blue"}>
                <Check />
                {seen === s.episodes.length ? "Watched" : `${seen} of ${s.episodes.length} watched`}
              </Badge>
            )}
          </p>
        </div>
      </div>
    </header>
  );
}

/** How far you are in this season, the next episode a press away when it is in this season, and a review of just this season. */
function YourSeason({ show, season: s, entry, seen, onEntry }: { show: TitleDetail; season: SeasonDetail; entry: LibraryEntry | null; seen: number; onEntry: (e: LibraryEntry) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const nextHere = entry?.next !== null && entry?.next !== undefined && entry.next.season === s.number ? entry.next : null;
  return (
    <div className="grid gap-4 rounded-surface bg-surface-sunken p-4 shadow-edge">
      <div className="grid gap-2">
        <p className="text-caption font-medium uppercase tracking-wide text-ink-tertiary">Your season</p>
        {s.episodes.length > 0 && (
          <div className="flex items-center gap-3">
            <ProgressBar value={seen} max={s.episodes.length} label="Episodes of this season watched" className="flex-1" />
            <span className="text-sm text-ink-secondary tabular-nums">
              {seen} of {s.episodes.length}
            </span>
          </div>
        )}
        {entry === null && <p className="text-sm text-ink-secondary">Not in your library yet.</p>}
      </div>
      <div className="grid gap-2">
        {nextHere !== null && (
          <Button
            variant="primary"
            loading={busy}
            onClick={() => {
              setBusy(true);
              api
                .watchedNext("tv", show.externalId)
                .then(onEntry)
                .catch((e: unknown) => toast({ tone: "error", message: errorMessage(e) }))
                .finally(() => setBusy(false));
            }}
          >
            <Play />
            Watched {formatProgress(nextHere)}
          </Button>
        )}
        <Button variant="secondary" onClick={() => navigate(reviewPath("tv", show.externalId, s.number))}>
          <PenLine />
          Review this season
        </Button>
      </div>
    </div>
  );
}

/** The season's plain facts, from its episodes: when it aired, how long and how well rated its episodes are. */
function Details({ season: s }: { season: SeasonDetail }) {
  const dated = s.episodes.map((e) => e.airDate).filter((d): d is string => d !== null).sort();
  const runtime = mean(s.episodes.map((e) => e.runtimeMinutes).filter((m): m is number => m !== null));
  const score = mean(s.episodes.map((e) => e.score).filter((m): m is number => m !== null));
  const rows: [string, string][] = [];
  if (dated.length > 0) rows.push(["Aired", dated.length === 1 ? longDate(dated[0]!) : `${longDate(dated[0]!)} – ${longDate(dated.at(-1)!)}`]);
  if (runtime !== null) rows.push(["Episodes", `About ${Math.round(runtime)} min`]);
  if (score !== null) rows.push(["Average score", `${score.toFixed(1)} on TMDB`]);
  if (rows.length === 0) return null;
  return (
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
  );
}

/** The show's other seasons, this one marked, each a step away. */
function OtherSeasons({ show, current }: { show: TitleDetail; current: number }) {
  if (show.seasons.length < 2) return null;
  return (
    <div className="grid gap-3">
      <h2 className="flex items-center gap-2 text-caption font-medium uppercase tracking-wide text-ink-tertiary">
        <Layers className="size-3.5" aria-hidden />
        Seasons
      </h2>
      <ul className="grid gap-1">
        {show.seasons.map((x) => (
          <li key={x.number}>
            <Link
              href={seasonPath(show.externalId, x.number)}
              aria-current={x.number === current ? "page" : undefined}
              className="-mx-2 flex items-center gap-3 rounded-control px-2 py-1.5 transition-colors hover:bg-tint-hover aria-[current=page]:bg-tint-active"
            >
              <span className="aspect-[2/3] w-8 shrink-0 overflow-hidden rounded-small bg-tint-hover">
                {x.posterPath !== null && <img src={tmdbImage(x.posterPath, "w185")} alt="" loading="lazy" className="size-full object-cover" />}
              </span>
              <span className="grid min-w-0">
                <span className="truncate text-sm font-medium text-ink">{x.name}</span>
                <span className="text-caption text-ink-tertiary tabular-nums">{[formatCount(x.episodeCount, "episode"), yearOf(x.airDate)].filter((y) => y !== null).join(" · ")}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EpisodeFacts({ episode: e }: { episode: Episode }) {
  return (
    <>
      {e.airDate !== null && <span className="tabular-nums">{longDate(e.airDate)}</span>}
      {e.runtimeMinutes !== null && <span className="tabular-nums">{e.runtimeMinutes} min</span>}
      {e.score !== null && (
        <span className="flex items-center gap-0.5 tabular-nums">
          <Star className="size-3 fill-current text-tag-yellow-ink" aria-hidden />
          {e.score.toFixed(1)}
        </span>
      )}
      {e.overview !== "" && <span className="mt-0.5 line-clamp-2 basis-full text-sm text-ink-secondary max-sm:hidden">{e.overview}</span>}
    </>
  );
}

function SeasonSkeleton() {
  return (
    <Page width="wide">
      <Loading label="Loading the season" className="grid gap-10">
        <Skeleton className="h-72 rounded-overlay" />
        <RankedListSkeleton count={6} imageShape="wide" imageSize="lg" />
      </Loading>
    </Page>
  );
}
