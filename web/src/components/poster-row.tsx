import { useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { CatalogKind, SearchResult } from "../../../src/catalog/shared.ts";
import { Link, titlePath } from "../routing.ts";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { cn } from "@kujoforall/paper-ui/lib/utils";
import { Tooltip } from "@kujoforall/paper-ui";

/**
 * A titled row of posters that scrolls sideways: by swipe on a phone, by its
 * arrows on a desktop. Each poster can be added to the library as "Plan to
 * watch" without leaving the row, or shows that it is already there.
 */
export function PosterRow({
  title,
  subtitle,
  items,
  inLibrary,
  onAdd,
}: {
  title: string;
  subtitle?: string;
  items: SearchResult[];
  inLibrary: (kind: CatalogKind, id: number) => boolean;
  onAdd: (kind: CatalogKind, id: number) => Promise<void>;
}) {
  const strip = useRef<HTMLUListElement>(null);
  const scroll = (direction: 1 | -1) => strip.current?.scrollBy({ left: direction * strip.current.clientWidth * 0.85, behavior: "smooth" });

  return (
    <section className="mt-12 first:mt-0">
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-h3 text-ink">{title}</h2>
          {subtitle !== undefined && <p className="mt-0.5 text-sm text-ink-secondary">{subtitle}</p>}
        </div>
        <div className="flex gap-1 max-md:hidden">
          {([-1, 1] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-label={d === 1 ? `More of ${title}` : `Back through ${title}`}
              onClick={() => scroll(d)}
              className="flex size-7 items-center justify-center rounded-control text-ink-secondary transition-colors hover:bg-tint-hover hover:text-ink"
            >
              {d === 1 ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
            </button>
          ))}
        </div>
      </div>
      <ul ref={strip} className="-mx-1 mt-4 flex snap-x snap-mandatory scroll-px-1 gap-4 overflow-x-auto px-1 pb-3 [scrollbar-width:thin]">
        {items.map((item) => (
          <li key={`${item.kind}:${item.externalId}`} className="w-32 shrink-0 snap-start sm:w-36">
            <PosterCard item={item} owned={inLibrary(item.kind, item.externalId)} onAdd={() => onAdd(item.kind, item.externalId)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A poster with its name and label, and a quick add to Plan to watch. Used by rows and grids. */
export function PosterCard({ item, owned, onAdd }: { item: SearchResult; owned: boolean; onAdd: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="group relative">
      <Link href={titlePath(item.kind, item.externalId)} className="block rounded-surface focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
        <Poster path={item.posterPath} alt="" size="w342" className="transition-[transform,box-shadow] duration-150 ease-out-notion group-hover:-translate-y-0.5 group-hover:shadow-md" />
        <p className="mt-2 line-clamp-2 text-sm font-medium text-ink">{item.name}</p>
      </Link>
      <p className="mt-1 flex items-center gap-1.5 text-caption text-ink-secondary">
        <TitleLabel title={item} size="sm" />
        {item.year !== null && <span className="tabular-nums">{item.year}</span>}
      </p>
      <Tooltip content={owned ? "In your library" : "Add to Plan to watch"} side="top">
        <button
          type="button"
          aria-label={owned ? `${item.name} is in your library` : `Add ${item.name} to Plan to watch`}
          disabled={owned || busy}
          onClick={() => {
            setBusy(true);
            void onAdd().finally(() => setBusy(false));
          }}
          className={cn(
            "absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full shadow-md backdrop-blur transition-[opacity,transform] duration-150",
            owned ? "bg-accent text-accent-ink" : "bg-surface/85 text-ink opacity-0 group-hover:opacity-100 hover:scale-110 focus-visible:opacity-100 max-md:opacity-100",
          )}
        >
          {owned ? <Check className="size-4" /> : <Plus className={cn("size-4", busy && "animate-pulse")} />}
        </button>
      </Tooltip>
    </div>
  );
}
