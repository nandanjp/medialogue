import { useEffect, useState, type ComponentPropsWithoutRef } from "react";
import { ChevronDown, Filter, X } from "lucide-react";
import { api } from "./api.ts";
import { browsePath, navigate, useCrumbs } from "./routing.ts";
import type { SearchResult } from "../../src/catalog/shared.ts";
import { BROWSE_KINDS, BROWSE_KIND_LABELS, browseType, type BrowseFilters, type BrowseSort, type Genre } from "../../src/discover/shared.ts";
import { POSTER_GRID, PosterCard } from "@/components/poster-row.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { cn } from "@kujoforall/paper-ui/lib/utils";
import {
  Button,
  CollectionLayout,
  CollectionToolbar,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  Field,
  LoadMore,
  NumberInput,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
} from "@kujoforall/paper-ui";

const SORT_LABELS: Record<BrowseSort, string> = { popular: "Most popular", rating: "Best rated", newest: "Newest" };
const RATINGS = [6, 7, 8, 9];
const thisYear = new Date().getFullYear();
const DECADES: [string, number, number][] = [
  ["This year", thisYear, thisYear],
  ["Last 5 years", thisYear - 4, thisYear],
  ["2010s", 2010, 2019],
  ["2000s", 2000, 2009],
];

/** A filter that opens a menu: the kit's secondary button, in the accent's tint while it narrows the list. */
function FilterTrigger({ label, active, className, ...props }: { label: string; active: boolean } & ComponentPropsWithoutRef<"button">) {
  return (
    <Button variant="secondary" size="sm" {...props} className={cn(active && "bg-accent-tint text-accent-text shadow-[0_0_0_1px_var(--accent)]", className)}>
      {label}
      <ChevronDown className="opacity-70" />
    </Button>
  );
}

export function Browse({ filters }: { filters: BrowseFilters }) {
  useCrumbs([{ label: "Discover", href: "/discover" }, { label: "Browse" }]);
  const library = useLibraryKeys();
  const [genres, setGenres] = useState<Genre[]>([]);
  const [results, setResults] = useState<{ query: string; items: SearchResult[]; page: number; totalPages: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choosingYears, setChoosingYears] = useState(false);
  const type = browseType(filters.kind);
  const query = browsePath(filters).split("?")[1]!;
  const set = (patch: Partial<BrowseFilters>) => navigate(browsePath({ ...filters, ...patch }), { replace: true });

  useEffect(() => {
    api.genres(type).then(setGenres, () => setGenres([]));
  }, [type]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .browse(query, 1, controller.signal)
      .then((page) => setResults({ query, items: page.results, page: page.page, totalPages: page.totalPages }))
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query]);

  const more = () => {
    if (results === null) return;
    setLoading(true);
    api
      .browse(results.query, results.page + 1)
      .then((page) => {
        // TMDB's order can shift between requests; a title never shows twice.
        const seen = new Set(results.items.map((r) => `${r.kind}:${r.externalId}`));
        setResults({ ...results, items: [...results.items, ...page.results.filter((r) => !seen.has(`${r.kind}:${r.externalId}`))], page: page.page, totalPages: page.totalPages });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  };

  const narrowed = filters.genres.length > 0 || filters.from !== null || filters.to !== null || filters.airing || filters.rating !== null;
  const clear = () => set({ genres: [], from: null, to: null, airing: false, rating: null });
  const genreNames = genres.filter((g) => filters.genres.includes(g.id)).map((g) => g.name);
  const years = filters.from === null && filters.to === null ? "Any year" : `${filters.from ?? "…"}–${filters.to ?? "now"}`;

  const toolbar = (
    <div className="grid gap-2">
      {/* One kind at a time: each is its own slice of TMDB, with its own genres. */}
      <ToggleGroup
        type="single"
        variant="secondary"
        size="sm"
        aria-label="What to browse"
        value={filters.kind}
        className="flex-wrap"
        // Genres differ between series and films, so changing between them clears the choice. Never none.
        onValueChange={(kind: string) => {
          const k = kind as BrowseFilters["kind"];
          if (kind !== "" && k !== filters.kind) set({ kind: k, genres: browseType(k) === type ? filters.genres : [], airing: browseType(k) === "tv" && filters.airing });
        }}
      >
        {BROWSE_KINDS.map((kind) => (
          <ToggleGroupItem key={kind} value={kind}>
            {BROWSE_KIND_LABELS[kind]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <CollectionToolbar
        filters={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <FilterTrigger label={genreNames.length === 0 ? "Any genre" : genreNames.length <= 2 ? genreNames.join(", ") : `${genreNames.length} genres`} active={genreNames.length > 0} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-96 w-60 overflow-y-auto">
                <DropdownMenuLabel>All of these</DropdownMenuLabel>
                {genres.map((g) => (
                  <DropdownMenuCheckboxItem
                    key={g.id}
                    checked={filters.genres.includes(g.id)}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(checked) => set({ genres: checked ? [...filters.genres, g.id] : filters.genres.filter((x) => x !== g.id) })}
                  >
                    {g.name}
                  </DropdownMenuCheckboxItem>
                ))}
                {type === "tv" && (
                  <>
                    <DropdownMenuSeparator />
                    <p className="px-2 py-1.5 text-caption text-ink-tertiary">TMDB has no Romance genre for series; most romances are filed as Drama or Comedy.</p>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Popover open={choosingYears} onOpenChange={setChoosingYears}>
              <PopoverTrigger asChild>
                <FilterTrigger label={years} active={filters.from !== null || filters.to !== null} />
              </PopoverTrigger>
              <PopoverContent align="start" className="grid w-64 gap-3">
                <YearRange from={filters.from} to={filters.to} onChange={(from, to) => set({ from, to })} />
                <div className="flex flex-wrap gap-1">
                  {DECADES.map(([label, from, to]) => (
                    <Button
                      key={label}
                      variant="secondary"
                      size="sm"
                      // A preset is a finished choice: the fields would keep their typed text while focused.
                      onClick={() => {
                        set({ from, to });
                        setChoosingYears(false);
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
            {type === "tv" && (
              <Toggle variant="secondary" size="sm" pressed={filters.airing} onPressedChange={(airing) => set({ airing })}>
                Still airing
              </Toggle>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <FilterTrigger label={filters.rating === null ? "Any rating" : `${filters.rating}+ on TMDB`} active={filters.rating !== null} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuRadioGroup value={String(filters.rating ?? "")} onValueChange={(v) => set({ rating: v === "" ? null : Number(v) })}>
                  <DropdownMenuRadioItem value="">Any rating</DropdownMenuRadioItem>
                  {RATINGS.map((r) => (
                    <DropdownMenuRadioItem key={r} value={String(r)}>
                      {r}+ out of 10
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {narrowed && (
              <Button variant="ghost" size="sm" className="text-ink-secondary" onClick={clear}>
                <X />
                Clear
              </Button>
            )}
          </>
        }
        view={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <FilterTrigger label={SORT_LABELS[filters.sort]} active={false} aria-label={`Sort, ${SORT_LABELS[filters.sort]}`} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup value={filters.sort} onValueChange={(v) => set({ sort: v as BrowseSort })}>
                {(Object.keys(SORT_LABELS) as BrowseSort[]).map((s) => (
                  <DropdownMenuRadioItem key={s} value={s}>
                    {SORT_LABELS[s]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
    </div>
  );

  return (
    <CollectionLayout title="Browse" lead="Narrow a slice of TMDB by genre, years and rating. Press + to plan to watch." toolbar={toolbar} stickyTop="top-11">
      {error !== null && results === null ? (
        <ErrorState title="TMDB isn't answering" description="It's usually back in a moment." detail={error} action={<Button onClick={() => navigate(browsePath(filters), { replace: true })}>Try again</Button>} />
      ) : results === null ? (
        <div aria-label="Loading" className={POSTER_GRID}>
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="aspect-[2/3]" />
          ))}
        </div>
      ) : results.items.length === 0 && !loading ? (
        <EmptyState icon={Filter} title="Nothing matches all of that" description="Try fewer filters." action={narrowed ? <Button onClick={clear}>Clear filters</Button> : undefined} />
      ) : (
        <>
          <ul className={cn(POSTER_GRID, "transition-opacity duration-(--duration-fast)", loading && results.query !== query && "opacity-50")}>
            {results.items.map((item) => (
              <li key={`${item.kind}:${item.externalId}`}>
                <PosterCard item={item} owned={library.has(item.kind, item.externalId)} onAdd={() => library.add(item.kind, item.externalId)} />
              </li>
            ))}
          </ul>
          <LoadMore className="mt-10" onLoad={more} loading={loading} hasMore={results.page < results.totalPages} label="Show more" endText={null} />
          <TmdbCredit />
        </>
      )}
    </CollectionLayout>
  );
}

/** From and to, as the kit's number fields; each takes effect once it's a whole year in range, never half-typed. */
function YearRange({ from, to, onChange }: { from: number | null; to: number | null; onChange: (from: number | null, to: number | null) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field label="From">
        <NumberInput value={from ?? undefined} min={1900} max={to ?? thisYear + 2} placeholder="Any" onChange={(n) => onChange(n ?? null, to)} />
      </Field>
      <Field label="To">
        <NumberInput value={to ?? undefined} min={from ?? 1900} max={thisYear + 2} placeholder="Now" onChange={(n) => onChange(from, n ?? null)} />
      </Field>
    </div>
  );
}
