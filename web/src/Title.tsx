import { useCallback, useEffect, useState } from "react";
import { api, NotFound } from "./api.ts";
import { navigate, searchPath, useCrumbs } from "./routing.ts";
import { tmdbImage, type CatalogKind, type TitleDetail } from "../../src/catalog/shared.ts";
import { LibraryPanel } from "@/components/library-panel.tsx";
import { Poster } from "@/components/poster.tsx";
import { CommunityPanel } from "@/components/community-panel.tsx";
import { ReviewsPanel } from "@/components/reviews-panel.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Badge, Button, DocumentLayout, ErrorState, Image, NotFound as NotFoundState, Section, Skeleton } from "@kujoforall/paper-ui";

const countryName = (code: string): string => new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
const year = (date: string | null): string | null => date?.slice(0, 4) ?? null;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function facts(t: TitleDetail): string[] {
  const out: string[] = [];
  const y = year(t.releasedOn);
  if (y !== null) out.push(y);
  if (t.kind === "tv") {
    if (t.seasonCount !== null && t.seasonCount > 1) out.push(plural(t.seasonCount, "season"));
    if (t.episodeCount !== null) out.push(plural(t.episodeCount, "episode"));
    if (t.runtimeMinutes !== null) out.push(`${t.runtimeMinutes} min episodes`);
  } else if (t.runtimeMinutes !== null && t.runtimeMinutes > 0) {
    out.push(t.runtimeMinutes >= 60 ? `${Math.floor(t.runtimeMinutes / 60)}h ${t.runtimeMinutes % 60}m` : `${t.runtimeMinutes}m`);
  }
  if (t.originCountries.length > 0) out.push(t.originCountries.map(countryName).join(", "));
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
  const [title, setTitle] = useState<TitleDetail | null>(null);
  const [error, setError] = useState<{ missing: boolean; message: string } | null>(null);
  useCrumbs([{ label: "Search", href: searchPath("") }, { label: title?.name ?? "…" }]);

  const load = useCallback(() => {
    setTitle(null);
    setError(null);
    api
      .title(kind, id)
      .then(setTitle)
      .catch((e: unknown) => setError({ missing: e instanceof NotFound, message: e instanceof Error ? e.message : String(e) }));
  }, [kind, id]);
  useEffect(load, [load]);

  if (error?.missing)
    return (
      <div className="px-5 pt-16">
        <NotFoundState title="TMDB has no such title" description="It may have been removed, or the link is wrong." action={<Button onClick={() => navigate("/search")}>Search for it</Button>} />
      </div>
    );
  if (error !== null)
    return (
      <div className="px-5 pt-16">
        <ErrorState title="This title could not be loaded" detail={error.message} action={<Button onClick={load}>Try again</Button>} />
      </div>
    );
  if (title === null)
    return (
      <div aria-label="Loading">
        <Skeleton className="h-[min(30vh,16rem)] rounded-none" />
        <div className="mx-auto -mt-16 grid max-w-[44rem] gap-3 px-5">
          <Skeleton className="aspect-[2/3] w-28" />
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
    );

  const regular = title.seasons.filter((s) => s.number !== 0);
  const specials = title.seasons.find((s) => s.number === 0);
  return (
    <DocumentLayout
      cover={title.backdropPath === null ? undefined : <Image src={tmdbImage(title.backdropPath, "w1280")} alt="" className="rounded-none" />}
      // The poster stands where a page's icon would, half over the backdrop.
      icon={<Poster path={title.posterPath} alt="" size="w342" className="w-28 shadow-popover sm:w-36" />}
      title={title.name}
      meta={
        <div className="grid gap-2">
          {title.originalName !== title.name && (
            <p className="text-lead text-ink-secondary" lang={title.originalLanguage}>
              {title.originalName}
            </p>
          )}
          <p className="flex flex-wrap items-center gap-1.5">
            <TitleLabel title={title} />
            {statusBadge(title)}
            <span className="tabular-nums">{facts(title).join(" · ")}</span>
          </p>
        </div>
      }
    >
      <LibraryPanel title={title} />
      {title.genres.length > 0 && (
        <ul aria-label="Genres" className="flex flex-wrap gap-1.5">
          {title.genres.map((g) => (
            <li key={g}>
              <Badge>{g}</Badge>
            </li>
          ))}
        </ul>
      )}
      {title.overview !== "" && <p className="leading-relaxed text-ink">{title.overview}</p>}
      <ReviewsPanel title={title} />
      <CommunityPanel title={title} myHandle={myHandle} />
      {regular.length > 0 && (
        <Section title="Seasons" className="mt-12!">
          <ul className="flex flex-col">
            {[...regular, ...(specials === undefined ? [] : [specials])].map((s) => (
              <li key={s.number} className="flex items-center gap-3 py-2 shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none">
                <Poster path={s.posterPath} alt="" size="w185" className="w-10 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className={s.number === 0 ? "text-sm text-ink-secondary" : "text-sm font-medium text-ink"}>{s.name}</p>
                  <p className="tabular-nums text-caption text-ink-tertiary">{[plural(s.episodeCount, "episode"), year(s.airDate)].filter((x) => x !== null).join(" · ")}</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <TmdbCredit />
    </DocumentLayout>
  );
}
