import { useState, type ReactNode } from "react";
import { Check, Plus, Star } from "lucide-react";
import type { CatalogKind, SearchResult } from "../../../src/catalog/shared.ts";
import { Link, titlePath } from "../routing.ts";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { ImageCard, ImageCardBadge, ImageCardButton, Shelf, ShelfSkeleton, Tooltip } from "@kujoforall/paper-ui";

/** Votes a TMDB score needs before it is shown: from fewer, it means little. */
const MIN_VOTES = 10;

/** Posters as a grid: two across on a phone, five at the widest. */
export const POSTER_GRID = "grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5";

/** A titled row of posters, the kit's shelf; each can be added to Plan to watch without leaving the row. */
export function PosterRow({
  title,
  subtitle,
  items,
  action,
  inLibrary,
  onAdd,
}: {
  title: string;
  subtitle?: string;
  items: SearchResult[];
  action?: ReactNode;
  inLibrary: (kind: CatalogKind, id: number) => boolean;
  onAdd: (kind: CatalogKind, id: number) => Promise<void>;
}) {
  return (
    <Shelf title={title} description={subtitle} action={action} itemClassName="w-32 sm:w-36">
      {items.map((item) => (
        <PosterCard key={`${item.kind}:${item.externalId}`} item={item} owned={inLibrary(item.kind, item.externalId)} onAdd={() => onAdd(item.kind, item.externalId)} />
      ))}
    </Shelf>
  );
}

/** A poster as the kit's picture card, its name and label under it, and a quick add to Plan to watch (a tick once it's in). Used by rows and grids. */
export function PosterCard({ item, owned, onAdd }: { item: SearchResult; owned: boolean; onAdd: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <ImageCard
        topRight={
          owned ? undefined : (
            <Tooltip content="Add to Plan to watch" side="top">
              <ImageCardButton
                aria-label={`Add ${item.name} to Plan to watch`}
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void onAdd().finally(() => setBusy(false));
                }}
              >
                <Plus />
              </ImageCardButton>
            </Tooltip>
          )
        }
        bottomLeft={
          owned ? (
            <ImageCardBadge role="img" aria-label="In your library">
              <Check />
            </ImageCardBadge>
          ) : undefined
        }
      >
        <Link href={titlePath(item.kind, item.externalId)} aria-label={item.name} className="block focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
          <Poster path={item.posterPath} alt="" size="w342" className="rounded-none shadow-none" />
        </Link>
      </ImageCard>
      <Link href={titlePath(item.kind, item.externalId)} tabIndex={-1} className="mt-2 line-clamp-2 text-sm font-medium text-ink hover:underline">
        {item.name}
      </Link>
      <p className="mt-1 flex items-center gap-1.5 text-caption text-ink-secondary">
        <TitleLabel title={item} size="sm" />
        {item.year !== null && <span className="tabular-nums">{item.year}</span>}
        {item.score !== null && item.votes >= MIN_VOTES && (
          <span className="flex items-center gap-0.5 tabular-nums" aria-label={`Scored ${item.score} out of 10 on TMDB`}>
            <Star className="size-3 fill-current text-tag-yellow-ink" aria-hidden />
            {item.score.toFixed(1)}
          </span>
        )}
      </p>
    </div>
  );
}

/** A row's shape while it loads: a heading and a few posters. */
/** A row of posters on its way: the kit's ShelfSkeleton, its cards the width PosterRow's are. */
export const PosterRowSkeleton = () => <ShelfSkeleton itemClassName="w-32 sm:w-36" />;
