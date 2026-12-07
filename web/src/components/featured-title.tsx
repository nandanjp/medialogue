import { useState } from "react";
import { Check, Plus, Star } from "lucide-react";
import { tmdbImage, type CatalogKind, type SearchResult } from "../../../src/catalog/shared.ts";
import { Link, titlePath } from "../routing.ts";
import { TitleLabel } from "@/components/title-label.tsx";
import { Button, Image, Loading, Skeleton } from "@kujoforall/paper-ui";

/* One title, large, to open a page with: its backdrop across the width, darkened
   towards the bottom, and on it the title, label, year and score, a line or two of
   its overview, and + Plan to watch and Open. Its own words over a picture use the
   on-media tokens, which keep their contrast on any still. */
export function FeaturedTitle({
  item,
  eyebrow,
  inLibrary,
  onAdd,
}: {
  item: SearchResult;
  /** A small line above the title: why this one ("#1 · Airing now"). */
  eyebrow: string;
  inLibrary: (kind: CatalogKind, id: number) => boolean;
  onAdd: (kind: CatalogKind, id: number) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const owned = inLibrary(item.kind, item.externalId);
  const picture = item.backdropPath ?? item.posterPath;
  return (
    // From a laptop's width it stands beside a list, as tall as the list is: the picture fills it instead of keeping 21:9.
    // Dark in both themes (the kit's `dark` scope): its words and buttons sit on a darkened picture, and the light
    // theme's colours (a mustard star, a pale label, a white button) were made for a light page, not for that.
    <section aria-label={`Featured: ${item.name}`} className="dark relative isolate animate-rise-in overflow-hidden rounded-overlay bg-tint-hover shadow-edge @5xl:h-full @5xl:min-h-[26rem]">
      {picture !== null && (
        <Image src={tmdbImage(picture, "w1280")} alt="" aspect={16 / 9} className="max-h-[26rem] min-h-72 w-full rounded-none sm:aspect-[21/9] @5xl:absolute @5xl:inset-0 @5xl:h-full @5xl:max-h-none [&_img]:object-cover" />
      )}
      {/* Dark at the foot, where the words are, clear at the top, where the picture is. */}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 grid gap-2 p-5 sm:p-7">
        <p className="text-caption font-medium tracking-wide text-on-media-ink/80 uppercase">{eyebrow}</p>
        <h2 className="max-w-2xl text-title text-on-media-ink [text-wrap:balance]">{item.name}</h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-on-media-ink/90">
          <TitleLabel title={item} size="sm" />
          {item.year !== null && <span className="tabular-nums">{item.year}</span>}
          {item.score !== null && item.votes >= 10 && (
            <span className="flex items-center gap-1 tabular-nums">
              <Star className="size-3.5 fill-current text-tag-yellow-ink" aria-hidden />
              {item.score.toFixed(1)}
            </span>
          )}
        </p>
        {item.overview !== "" && <p className="line-clamp-2 max-w-2xl text-sm text-on-media-ink/85 max-sm:hidden">{item.overview}</p>}
        <div className="mt-1 flex flex-wrap gap-2">
          {owned ? (
            <Button variant="secondary" disabled>
              <Check />
              In your library
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={busy}
              onClick={() => {
                setBusy(true);
                void onAdd(item.kind, item.externalId).finally(() => setBusy(false));
              }}
            >
              <Plus />
              Plan to watch
            </Button>
          )}
          <Button variant="secondary" asChild>
            <Link href={titlePath(item.kind, item.externalId)}>Open</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

export function FeaturedTitleSkeleton() {
  return (
    <Loading label="Loading">
      <Skeleton className="h-72 rounded-overlay sm:h-[min(26rem,40vw)]" />
    </Loading>
  );
}
