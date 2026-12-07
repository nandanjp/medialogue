import { useState, type ReactNode } from "react";
import { Check, Clapperboard, Plus, Star, type LucideIcon } from "lucide-react";
import { tmdbImage, type CatalogKind, type SearchResult } from "../../../src/catalog/shared.ts";
import { Link, titlePath } from "../routing.ts";
import { TitleLabel } from "@/components/title-label.tsx";
import { Button, Heading, IconTile, Image, RankedList, RankedListSkeleton, Text, Tooltip, type TagColor } from "@kujoforall/paper-ui";

/** Votes a TMDB score needs before it is shown: from fewer, it means little. */
const MIN_VOTES = 10;

/* A section of Discover: a heading, a line under it and See all, then titles as the
   kit's RankedList, read down the page. Numbered when the order means something
   (top rated, popular); `marker` puts a date in the number's place (coming soon). */
export function TitleList({
  title,
  subtitle,
  icon,
  color,
  action,
  items,
  numbered = true,
  marker,
  inLibrary,
  onAdd,
}: {
  title: string;
  subtitle?: string;
  /** The section's icon and tag colour: its heading's tile, and the tint across the card's top. */
  icon: LucideIcon;
  color: TagColor;
  action?: ReactNode;
  /** Undefined while loading: the list's own shape stands in. */
  items: SearchResult[] | undefined;
  numbered?: boolean;
  marker?: (item: SearchResult) => ReactNode;
  inLibrary: (kind: CatalogKind, id: number) => boolean;
  onAdd: (kind: CatalogKind, id: number) => Promise<void>;
}) {
  return (
    // A card, its top tinted in the section's colour, so lists side by side read as separate things.
    <section className="min-w-0 overflow-hidden rounded-overlay bg-surface shadow-edge">
      <div className="px-3 pt-4 pb-3 sm:px-4" style={{ background: `linear-gradient(to bottom, var(--tag-${color}-bg), transparent)` }}>
        <SectionHeading title={title} subtitle={subtitle} icon={icon} color={color} action={action} />
      </div>
      <div className="px-3 pb-3 sm:px-4">
      {items === undefined ? (
        <RankedListSkeleton label={`Loading ${title}`} imageShape="wide" />
      ) : (
        <RankedList
          label={title}
          numbered={numbered}
          imageShape="wide"
          link={Link}
          items={items.map((item) => ({
            key: `${item.kind}:${item.externalId}`,
            href: titlePath(item.kind, item.externalId),
            title: item.name,
            marker: marker?.(item),
            // A still, wide like the row; a title TMDB has no still for shows its poster, cut to the same shape.
            image: (
              <Image
                src={item.backdropPath !== null ? tmdbImage(item.backdropPath, "w300") : item.posterPath !== null ? tmdbImage(item.posterPath, "w185") : null}
                alt=""
                aspect={16 / 9}
                loading="lazy"
                icon={<Clapperboard />}
                className="rounded-none"
              />
            ),
            meta: (
              <>
                <TitleLabel title={item} size="sm" />
                {item.year !== null && <span className="tabular-nums">{item.year}</span>}
                {item.score !== null && item.votes >= MIN_VOTES && (
                  <span className="flex items-center gap-0.5 tabular-nums" aria-label={`Scored ${item.score} out of 10 on TMDB`}>
                    <Star className="size-3 fill-current text-tag-yellow-ink" aria-hidden />
                    {item.score.toFixed(1)}
                  </span>
                )}
              </>
            ),
            trailing: <AddButton item={item} owned={inLibrary(item.kind, item.externalId)} onAdd={() => onAdd(item.kind, item.externalId)} />,
          }))}
        />
      )}
      </div>
    </section>
  );
}

/** A Discover section's heading: its icon tile level with the title, the line under the title only, and the action on the title's line. */
export function SectionHeading({ title, subtitle, icon, color, action }: { title: string; subtitle?: string; icon: LucideIcon; color: TagColor; action?: ReactNode }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3">
      <IconTile icon={icon} color={color} />
      <Heading level={2} flush className="text-lead">
        {title}
      </Heading>
      {action !== undefined ? <div className="justify-self-end">{action}</div> : <span />}
      {subtitle !== undefined && (
        <Text tone="secondary" size="sm" className="col-start-2 col-end-4">
          {subtitle}
        </Text>
      )}
    </div>
  );
}

/** + to Plan to watch, or a tick once it's in the library. */
function AddButton({ item, owned, onAdd }: { item: SearchResult; owned: boolean; onAdd: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  if (owned)
    return (
      <span role="img" aria-label="In your library" className="flex size-8 items-center justify-center text-ink-tertiary">
        <Check className="size-4" />
      </span>
    );
  return (
    <Tooltip content="Add to Plan to watch" side="left">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Add ${item.name} to Plan to watch`}
        loading={busy}
        onClick={() => {
          setBusy(true);
          void onAdd().finally(() => setBusy(false));
        }}
      >
        <Plus />
      </Button>
    </Tooltip>
  );
}
