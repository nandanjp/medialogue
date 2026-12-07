import { useState, type ReactNode } from "react";
import { Check, Clapperboard, Plus, Star, type LucideIcon } from "lucide-react";
import { tmdbImage, type CatalogKind, type SearchResult } from "../../../src/catalog/shared.ts";
import { Link, titlePath } from "../routing.ts";
import { TitleLabel } from "@/components/title-label.tsx";
import {
  Button,
  IconTile,
  Image,
  ImageCard,
  ImageCardBadge,
  ImageCardButton,
  ImageCardTitle,
  Loading,
  RankedList,
  RankedListSkeleton,
  Section,
  Skeleton,
  Tooltip,
  type TagColor,
} from "@kujoforall/paper-ui";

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

/* A section of Discover: the kit's Section, headed by its icon tile, then its first
   title drawn large (the lead, the kit's ImageCard) and the rest as the kit's
   RankedList, numbered on from the lead, straight on the page. Numbered when
   the order means something (top rated, popular); `marker` puts something else
   in the number's place (a date, for coming soon), on the lead's badge too. */
export function TitleList({
  title,
  subtitle,
  icon,
  color,
  action,
  items,
  numbered = true,
  from = 1,
  leads = true,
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
  /** The first rank shown, when the list goes on from a title shown above it (the page's featured one): 2. */
  from?: number;
  /** Draw the first title large. Off beside the featured title, which is this list's lead already. */
  leads?: boolean;
  marker?: (item: SearchResult) => ReactNode;
  inLibrary: (kind: CatalogKind, id: number) => boolean;
  onAdd: (kind: CatalogKind, id: number) => Promise<void>;
}) {
  const [lead, ...after] = items ?? [];
  const rest = leads ? after : (items ?? []);
  return (
    <Section title={title} description={subtitle} icon={<IconTile icon={icon} color={color} />} aside={action}>
      {items === undefined ? (
        <div className="grid gap-2">
          <Loading label={`Loading ${title}`}>
            {leads && <Skeleton className="aspect-video rounded-surface" />}
          </Loading>
          <RankedListSkeleton count={leads ? 4 : 7} imageShape="wide" />
        </div>
      ) : lead === undefined ? null : (
        <>
          {leads && <Lead item={lead} badge={marker?.(lead) ?? (numbered ? `#${from}` : undefined)} owned={inLibrary(lead.kind, lead.externalId)} onAdd={() => onAdd(lead.kind, lead.externalId)} />}
          <RankedList
            label={title}
            numbered={numbered}
            start={leads ? from + 1 : from}
            imageShape="wide"
            link={Link}
            className={leads ? "mt-3" : undefined}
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
        </>
      )}
    </Section>
  );
}

/** A list's first title, large: the kit's ImageCard, its still with a badge (#1, or a date), its name, facts and a line of overview under it, and + Add in the corner. */
function Lead({ item, badge, owned, onAdd }: { item: SearchResult; badge?: ReactNode; owned: boolean; onAdd: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <ImageCard
      className="animate-rise-in"
      topRight={
        owned ? (
          <ImageCardBadge role="img" aria-label="In your library">
            <Check />
          </ImageCardBadge>
        ) : (
          <ImageCardButton
            always
            aria-label={`Add ${item.name} to Plan to watch`}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onAdd().finally(() => setBusy(false));
            }}
          >
            <Plus />
          </ImageCardButton>
        )
      }
      // A rank, or a date (whose month and day are drawn in the badge's ink in either theme).
      bottomLeft={badge === undefined ? undefined : <ImageCardBadge className="size-auto rounded-control px-2 py-1 text-sm font-semibold leading-none [&_*]:text-on-media-ink!">{badge}</ImageCardBadge>}
      caption={
        <div className="grid gap-1">
          <ImageCardTitle asChild>
            <Link href={titlePath(item.kind, item.externalId)}>{item.name}</Link>
          </ImageCardTitle>
          <p className="flex flex-wrap items-center gap-x-1.5 text-caption text-ink-secondary">
            <Facts item={item} />
          </p>
          {item.overview !== "" && <p className="line-clamp-2 text-sm text-ink-secondary">{item.overview}</p>}
        </div>
      }
    >
      <Image src={still(item, "w780")} alt="" aspect={16 / 9} loading="lazy" icon={<Clapperboard />} className="rounded-none" />
    </ImageCard>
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
