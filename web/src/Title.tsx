import { useEffect, useState } from "react";
import { api, NotFound } from "./api.ts";
import { searchPath, useCrumbs } from "./routing.ts";
import { tmdbImage, type CatalogKind, type TitleDetail } from "../../src/catalog/shared.ts";
import { LibraryPanel } from "@/components/library-panel.tsx";
import { Poster } from "@/components/poster.tsx";
import { CommunityPanel } from "@/components/community-panel.tsx";
import { ReviewsPanel } from "@/components/reviews-panel.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Badge } from "@/ui/badge.tsx";
import { Image } from "@/ui/image.tsx";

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
  const [error, setError] = useState<string | null>(null);
  useCrumbs([{ label: "Search", href: searchPath("") }, { label: title?.name ?? "…" }]);

  useEffect(() => {
    setTitle(null);
    setError(null);
    api
      .title(kind, id)
      .then(setTitle)
      .catch((e: unknown) => setError(e instanceof NotFound ? "TMDB has no such title." : e instanceof Error ? e.message : String(e)));
  }, [kind, id]);

  if (error !== null) return <p role="alert" className="text-danger">{error}</p>;
  if (title === null) return null;

  const regular = title.seasons.filter((s) => s.number !== 0);
  const specials = title.seasons.find((s) => s.number === 0);

  return (
    <article>
      {title.backdropPath !== null && (
        // Bleeds to the edges of the page's column, and fades into the page below it.
        <div className="relative -mx-5 -mt-10 mb-[-6rem] sm:-mx-10 md:-mt-14">
          <Image src={tmdbImage(title.backdropPath, "w1280")} alt="" aspect={16 / 9} className="max-h-[22rem] w-full" />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-surface/60 to-surface" />
        </div>
      )}

      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end">
        <Poster path={title.posterPath} alt={`Poster for ${title.name}`} size="w500" className="w-36 shrink-0 shadow-lg sm:w-48" />
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <TitleLabel title={title} />
            {statusBadge(title)}
          </div>
          <h1 className="text-title text-ink">{title.name}</h1>
          {title.originalName !== title.name && <p className="mt-1 text-lg text-ink-secondary" lang={title.originalLanguage}>{title.originalName}</p>}
          <p className="numeric mt-3 text-sm text-ink-secondary">{facts(title).join(" · ")}</p>
        </div>
      </div>

      <LibraryPanel title={title} />

      {title.genres.length > 0 && (
        <ul className="mt-6 flex flex-wrap gap-1.5">
          {title.genres.map((g) => (
            <li key={g}>
              <Badge>{g}</Badge>
            </li>
          ))}
        </ul>
      )}

      {title.overview !== "" && <p className="mt-6 max-w-[42rem] leading-relaxed text-ink">{title.overview}</p>}

      <ReviewsPanel title={title} />
      <CommunityPanel title={title} myHandle={myHandle} />

      {regular.length > 0 && (
        <section className="mt-12">
          <h2 className="text-h3 text-ink">Seasons</h2>
          <ul className="mt-3 flex flex-col">
            {[...regular, ...(specials === undefined ? [] : [specials])].map((s) => (
              <li key={s.number} className="flex items-center gap-3 py-2 shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none">
                <Poster path={s.posterPath} alt="" size="w185" className="w-10 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className={s.number === 0 ? "text-sm text-ink-secondary" : "text-sm font-medium text-ink"}>{s.name}</p>
                  <p className="numeric text-caption text-ink-tertiary">
                    {[plural(s.episodeCount, "episode"), year(s.airDate)].filter((x) => x !== null).join(" · ")}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <TmdbCredit />
    </article>
  );
}
