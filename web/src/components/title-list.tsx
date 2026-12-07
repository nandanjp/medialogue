import { useState, type ReactNode } from "react";
import { Check, Clapperboard, Plus, Star, type LucideIcon } from "lucide-react";
import { tmdbImage, type CatalogKind, type SearchResult } from "../../../src/catalog/shared.ts";
import { Link, titlePath } from "../routing.ts";
import { TitleLabel } from "@/components/title-label.tsx";
import { Button, Heading, IconTile, Image, Loading, RankedList, RankedListSkeleton, Skeleton, Text, Tooltip, type TagColor } from "@kujoforall/paper-ui";

/** Votes a TMDB score needs before it is shown: from fewer, it means little. */
const MIN_VOTES = 10;

const still = (item: SearchResult, size: "w300" | "w780") => {
  const path = item.backdropPath ?? item.posterPath;
  return path === null ? null : tmdbImage(path, size);
};

/** A title's label, year and score, as every row and the lead show them. */
function Facts({ item }: { item: SearchResult }) {
  return (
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
  );
}

/* A section of Discover: a card with its heading, then its first title drawn large
   (the lead: its still, overview and + Add) and the rest as the kit's RankedList,
   numbered on from 2. Numbered when the order means something (top rated,
   popular); `marker` puts something else in the number's place (a date, for
   coming soon), on the lead's badge too. */
export function TitleList({
  title,
  subtitle,
  icon,
  color,
  action,
  items,
  numbered = true,
  from = 1,
  marker,
  inLibrary,
  onAdd,
}: {
  title: string;
  subtitle?: string;
  /** The section's icon and tag colour, on its heading's tile. */
  icon: LucideIcon;
  color: TagColor;
  action?: ReactNode;
  /** Undefined while loading: the list's own shape stands in. */
  items: SearchResult[] | undefined;
  numbered?: boolean;
  /** The lead's rank, when the list goes on from a title shown above it (the page's featured one): 2. */
  from?: number;
  marker?: (item: SearchResult) => ReactNode;
  inLibrary: (kind: CatalogKind, id: number) => boolean;
  onAdd: (kind: CatalogKind, id: number) => Promise<void>;
}) {
  const [lead, ...rest] = items ?? [];
  return (
    <section className="min-w-0 overflow-hidden rounded-overlay bg-surface shadow-edge">
      <div className="px-3 pt-4 pb-3 sm:px-4">
        <SectionHeading title={title} subtitle={subtitle} icon={icon} color={color} action={action} />
      </div>
      {items === undefined ? (
        <div className="grid gap-2 px-3 pb-3 sm:px-4">
          <Loading label={`Loading ${title}`}>
            <Skeleton className="aspect-video rounded-surface" />
          </Loading>
          <RankedListSkeleton count={4} imageShape="wide" />
        </div>
      ) : lead === undefined ? null : (
        <>
          <Lead item={lead} badge={marker?.(lead) ?? (numbered ? `#${from}` : undefined)} owned={inLibrary(lead.kind, lead.externalId)} onAdd={() => onAdd(lead.kind, lead.externalId)} />
          <div className="px-3 pt-2 pb-3 sm:px-4">
            <RankedList
              label={title}
              numbered={numbered}
              start={from + 1}
              imageShape="wide"
              link={Link}
              items={rest.map((item) => ({
                key: `${item.kind}:${item.externalId}`,
                href: titlePath(item.kind, item.externalId),
                title: item.name,
                marker: marker?.(item),
                // A still, wide like the row; a title TMDB has no still for shows its poster, cut to the same shape.
                image: <Image src={still(item, "w300")} alt="" aspect={16 / 9} loading="lazy" icon={<Clapperboard />} className="rounded-none" />,
                meta: <Facts item={item} />,
                trailing: <AddButton item={item} owned={inLibrary(item.kind, item.externalId)} onAdd={() => onAdd(item.kind, item.externalId)} />,
              }))}
            />
          </div>
        </>
      )}
    </section>
  );
}

/** A list's first title, large: its still with a badge (#1, or a date), then its name, facts, a line of overview and + Add. */
function Lead({ item, badge, owned, onAdd }: { item: SearchResult; badge?: ReactNode; owned: boolean; onAdd: () => Promise<void> }) {
  return (
    <div className="group/lead relative mx-3 animate-rise-in overflow-hidden rounded-surface shadow-edge transition-colors duration-(--duration-fast) hover:bg-tint-hover sm:mx-4">
      <div className="relative">
        <Image src={still(item, "w780")} alt="" aspect={16 / 9} loading="lazy" icon={<Clapperboard />} className="rounded-none" />
        {/* Everything in the badge (a date's month and day too) in the on-media ink: it sits on a dark disc in either theme. */}
        {badge !== undefined && <span className="absolute top-2 left-2 rounded-control bg-on-media-strong px-2 py-1 text-sm font-semibold leading-none text-on-media-ink backdrop-blur-sm [&_*]:text-on-media-ink!">{badge}</span>}
      </div>
      <div className="flex items-start gap-2 p-3">
        <div className="grid min-w-0 flex-1 gap-1">
          {/* The name is the card's link, stretched over it; + Add sits above and presses on its own. */}
          <Link href={titlePath(item.kind, item.externalId)} className="stretched-link font-medium text-ink">
            {item.name}
          </Link>
          <span className="flex flex-wrap items-center gap-x-1.5 text-caption text-ink-secondary">
            <Facts item={item} />
          </span>
          {item.overview !== "" && <span className="line-clamp-2 text-sm text-ink-secondary">{item.overview}</span>}
        </div>
        <span className="relative z-1 shrink-0">
          <AddButton item={item} owned={owned} onAdd={onAdd} />
        </span>
      </div>
    </div>
  );
}

/** A Discover section's heading: its icon tile centred on the title and the line under it together, and the action likewise. */
export function SectionHeading({ title, subtitle, icon, color, action }: { title: string; subtitle?: string; icon: LucideIcon; color: TagColor; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <IconTile icon={icon} color={color} />
      <div className="min-w-0 flex-1">
        <Heading level={2} flush className="text-lead leading-tight">
          {title}
        </Heading>
        {subtitle !== undefined && (
          <Text tone="secondary" size="sm" className="mt-0.5 leading-snug">
            {subtitle}
          </Text>
        )}
      </div>
      {action !== undefined && <div className="shrink-0">{action}</div>}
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
