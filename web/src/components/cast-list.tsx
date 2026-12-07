import { useState, type ReactNode } from "react";
import { User, Users } from "lucide-react";
import { Link, personPath } from "../routing.ts";
import { tmdbImage, type CastMember } from "../../../src/catalog/shared.ts";
import { Button, IconTile, Loading, Section, Skeleton } from "@kujoforall/paper-ui";
import { formatCount } from "@/lib/format.ts";

const CAST_FIRST = 12;

/** Who is in it: a dozen first, by billing, each to their own page; the rest on asking. Undefined while loading. */
export function CastList({ cast, isSeries, aside, description }: { cast: CastMember[] | undefined; isSeries: boolean; aside?: ReactNode; description?: ReactNode }) {
  const [all, setAll] = useState(false);
  const shown = cast === undefined ? [] : all ? cast : cast.slice(0, CAST_FIRST);
  return (
    <Section title="Cast" icon={<IconTile icon={Users} color="orange" />} aside={aside} description={description}>
      {cast === undefined ? (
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
      ) : cast.length === 0 ? (
        <p className="text-sm text-ink-tertiary">TMDB lists no cast for this yet.</p>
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
          {!all && cast.length > CAST_FIRST && (
            <Button variant="ghost" className="mt-3 text-ink-secondary" onClick={() => setAll(true)}>
              Show all {cast.length}
            </Button>
          )}
        </>
      )}
    </Section>
  );
}
