import { Check, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { api, NotFound } from "./api.ts";
import { Link, searchPath, seasonPath, titlePath, useCrumbs } from "./routing.ts";
import { tmdbImage, type Episode } from "../../src/catalog/shared.ts";
import type { Progress } from "../../src/library/shared.ts";
import { Poster } from "@/components/poster.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Badge, Button, Image, Page, RankedList, RankedListSkeleton, Skeleton } from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { formatCount, yearOf } from "@/lib/format.ts";
import { Failed, Missing } from "@/components/states.tsx";

/* One season of a series (step 28): its poster, name and story, then every episode
   with its still, date, length, score and story; those already watched, by the
   library's progress, ticked. The seasons either side are a step away. */

const longDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const watched = (progress: Progress | null, season: number, episode: number) =>
  progress !== null && (season < progress.season || (season === progress.season && episode <= progress.episode));

export function Season({ id, season }: { id: number; season: number }) {
  const show = useResource((signal) => api.title("tv", id, signal), [id]);
  const detail = useResource((signal) => api.season(id, season, signal), [id, season]);
  const entry = useResource((signal) => api.entry("tv", id, signal), [id]);
  const name = show.data?.name;
  useCrumbs([{ label: "Search", href: searchPath("") }, { label: name ?? "…", href: titlePath("tv", id) }, { label: detail.data?.name ?? `Season ${season}` }]);

  if (detail.error instanceof NotFound || show.error instanceof NotFound)
    return <Missing title="TMDB has no such season" description="The show may have fewer seasons, or the link is wrong." href={titlePath("tv", id)} action="Back to the show" />;
  const error = detail.error ?? show.error;
  if (error !== null) return <Failed title="This season couldn't be loaded" error={error} retry={detail.reload} />;

  const s = detail.data;
  const seasons = (show.data?.seasons ?? []).map((x) => x.number).sort((a, b) => a - b);
  const at = seasons.indexOf(season);
  const before = at > 0 ? seasons[at - 1] : undefined;
  const after = at >= 0 && at < seasons.length - 1 ? seasons[at + 1] : undefined;
  const progress = entry.data?.progress ?? null;
  const seen = s === undefined ? 0 : s.episodes.filter((e) => watched(progress, season, e.number)).length;

  return (
    <Page width="wide">
      <div className="grid gap-10">
        <header className="flex flex-col gap-6 @xl:flex-row @xl:items-end">
          {s === undefined ? <Skeleton className="aspect-[2/3] w-28 @xl:w-36" /> : <Poster path={s.posterPath ?? show.data?.posterPath ?? null} alt="" size="w342" className="w-28 shrink-0 shadow-popover @xl:w-36" />}
          <div className="grid min-w-0 gap-2">
            {name !== undefined && (
              <Link href={titlePath("tv", id)} className="text-sm font-medium text-ink-secondary hover:text-ink hover:underline">
                {name}
              </Link>
            )}
            {s === undefined ? <Skeleton className="h-10 w-56" /> : <h1 className="text-display text-ink [text-wrap:balance]">{s.name}</h1>}
            {s !== undefined && (
              <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-secondary tabular-nums">
                <span>{[yearOf(s.airDate), formatCount(s.episodes.length, "episode")].filter((x) => x !== null).join(" · ")}</span>
                {seen > 0 && (
                  <Badge color={seen === s.episodes.length ? "green" : "blue"}>
                    <Check />
                    {seen === s.episodes.length ? "Watched" : `${seen} of ${s.episodes.length} watched`}
                  </Badge>
                )}
              </p>
            )}
            {s !== undefined && s.overview !== "" && <p className="max-w-[65ch] leading-relaxed text-ink">{s.overview}</p>}
          </div>
        </header>

        {s === undefined ? (
          <RankedListSkeleton count={6} imageShape="wide" imageSize="lg" label="Loading the episodes" />
        ) : s.episodes.length === 0 ? (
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

        {(before !== undefined || after !== undefined) && (
          <nav aria-label="Other seasons" className="flex items-center justify-between gap-3 shadow-edge-t pt-6">
            {before !== undefined ? (
              <Button variant="ghost" asChild>
                <Link href={seasonPath(id, before)}>
                  <ChevronLeft />
                  {before === 0 ? "Specials" : `Season ${before}`}
                </Link>
              </Button>
            ) : (
              <span />
            )}
            {after !== undefined && (
              <Button variant="ghost" asChild>
                <Link href={seasonPath(id, after)}>
                  {`Season ${after}`}
                  <ChevronRight />
                </Link>
              </Button>
            )}
          </nav>
        )}
        <TmdbCredit />
      </div>
    </Page>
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
