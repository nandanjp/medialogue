import { useEffect, useState } from "react";
import { ArrowLeft, Check, ChevronDown, X } from "lucide-react";
import { api } from "./api.ts";
import { browsePath, Link, navigate, useCrumbs } from "./routing.ts";
import type { SearchResult } from "../../src/catalog/shared.ts";
import { BROWSE_KINDS, BROWSE_KIND_LABELS, browseType, type BrowseFilters, type BrowseSort, type Genre } from "../../src/discover/shared.ts";
import { PosterCard } from "@/components/poster-row.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { cn } from "@/lib/utils.ts";
import { Button } from "@/ui/button.tsx";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/ui/dropdown-menu.tsx";

const SORT_LABELS: Record<BrowseSort, string> = { popular: "Most popular", rating: "Best rated", newest: "Newest" };
const RATINGS = [6, 7, 8, 9];
const thisYear = new Date().getFullYear();

/** A filter's button: quiet when unset, filled when it narrows the list. */
function FilterButton({ label, active, ...props }: { label: string; active: boolean } & React.ComponentPropsWithoutRef<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "flex h-7 items-center gap-1 rounded-control px-2.5 text-sm transition-colors duration-100",
        active ? "bg-accent-tint font-medium text-accent-text" : "bg-tint-hover text-ink-secondary hover:bg-tint-active hover:text-ink",
      )}
    >
      {label}
      <ChevronDown className="size-3.5 opacity-70" />
    </button>
  );
}

export function Browse({ filters }: { filters: BrowseFilters }) {
  useCrumbs([{ label: "Discover", href: "/discover" }, { label: "Browse" }]);
  const library = useLibraryKeys();
  const [genres, setGenres] = useState<Genre[]>([]);
  const [results, setResults] = useState<{ query: string; items: SearchResult[]; page: number; totalPages: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
  const genreNames = genres.filter((g) => filters.genres.includes(g.id)).map((g) => g.name);
  const years = filters.from === null && filters.to === null ? "Any year" : `${filters.from ?? "…"}–${filters.to ?? "now"}`;

  return (
    <div>
      <Link href="/discover" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-secondary hover:text-ink">
        <ArrowLeft className="size-4" />
        Discover
      </Link>
      <h1 className="text-title text-ink">Browse</h1>

      {/* One kind at a time: each is its own slice of TMDB, with its own genres. */}
      <div role="radiogroup" aria-label="What to browse" className="mt-6 flex flex-wrap gap-1.5">
        {BROWSE_KINDS.map((kind) => {
          const on = kind === filters.kind;
          return (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={on}
              // Genres differ between series and films, so changing between them clears the choice.
              onClick={() => !on && set({ kind, genres: browseType(kind) === type ? filters.genres : [], airing: browseType(kind) === "tv" && filters.airing })}
              className={cn(
                "h-8 rounded-full px-3.5 text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-95",
                on ? "bg-ink text-surface" : "bg-tint-hover text-ink-secondary hover:bg-tint-active hover:text-ink",
              )}
            >
              {BROWSE_KIND_LABELS[kind]}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <FilterButton label={genreNames.length === 0 ? "Any genre" : genreNames.length <= 2 ? genreNames.join(", ") : `${genreNames.length} genres`} active={genreNames.length > 0} />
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

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <FilterButton label={years} active={filters.from !== null || filters.to !== null} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56 p-3">
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <YearInput label="From" value={filters.from} max={filters.to ?? thisYear + 2} onCommit={(from) => set({ from })} />
              <span>–</span>
              <YearInput label="To" value={filters.to} min={filters.from ?? 1900} onCommit={(to) => set({ to })} />
            </div>
            <div className="mt-3 flex flex-wrap gap-1">
              {[
                ["This year", thisYear, thisYear],
                ["Last 5 years", thisYear - 4, thisYear],
                ["2010s", 2010, 2019],
                ["2000s", 2000, 2009],
              ].map(([label, from, to]) => (
                <button key={label} type="button" onClick={() => set({ from: from as number, to: to as number })} className="rounded-control bg-tint-hover px-2 py-1 text-caption text-ink-secondary hover:bg-tint-active hover:text-ink">
                  {label}
                </button>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {type === "tv" && (
          <button
            type="button"
            aria-pressed={filters.airing}
            onClick={() => set({ airing: !filters.airing })}
            className={cn("flex h-7 items-center gap-1 rounded-control px-2.5 text-sm transition-colors duration-100", filters.airing ? "bg-accent-tint font-medium text-accent-text" : "bg-tint-hover text-ink-secondary hover:bg-tint-active hover:text-ink")}
          >
            {filters.airing && <Check className="size-3.5" />}
            Still airing
          </button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <FilterButton label={filters.rating === null ? "Any rating" : `${filters.rating}+ on TMDB`} active={filters.rating !== null} />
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

        <span className="mx-1 h-4 w-px bg-hairline-strong max-sm:hidden" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <FilterButton label={SORT_LABELS[filters.sort]} active={false} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup value={filters.sort} onValueChange={(v) => set({ sort: v as BrowseSort })}>
              {(Object.keys(SORT_LABELS) as BrowseSort[]).map((s) => (
                <DropdownMenuRadioItem key={s} value={s}>
                  {SORT_LABELS[s]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {narrowed && (
          <Button variant="ghost" size="sm" className="h-7 text-ink-secondary" onClick={() => set({ genres: [], from: null, to: null, airing: false, rating: null })}>
            <X />
            Clear
          </Button>
        )}
      </div>

      {error !== null && (
        <p role="alert" className="mt-6 text-sm text-danger">
          {error}
        </p>
      )}

      {results !== null && results.items.length === 0 && !loading && error === null && <p className="mt-10 text-ink-secondary">Nothing matches all of that. Try fewer filters.</p>}

      {results !== null && results.items.length > 0 && (
        <ul className={cn("mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5 transition-opacity duration-150", loading && results.query !== query && "opacity-50")}>
          {results.items.map((item) => (
            <li key={`${item.kind}:${item.externalId}`}>
              <PosterCard item={item} owned={library.has(item.kind, item.externalId)} onAdd={() => library.add(item.kind, item.externalId)} />
            </li>
          ))}
        </ul>
      )}

      {results !== null && results.page < results.totalPages && (
        <div className="mt-10 flex justify-center">
          <Button onClick={more} disabled={loading}>
            {loading ? "Loading" : "Show more"}
          </Button>
        </div>
      )}

      {results !== null && <TmdbCredit />}
    </div>
  );
}

/** A year typed in; it takes effect on Enter or leaving the field, never half-typed. */
function YearInput({ label, value, min = 1900, max = thisYear + 2, onCommit }: { label: string; value: number | null; min?: number; max?: number; onCommit: (year: number | null) => void }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const commit = () => {
    if (text.trim() === "") return onCommit(null);
    const n = Number(text);
    if (Number.isInteger(n) && n >= min && n <= max) onCommit(n);
    else setText(value === null ? "" : String(value));
  };
  return (
    <input
      aria-label={label}
      placeholder={label}
      inputMode="numeric"
      maxLength={4}
      value={text}
      onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => {
        // Inside a menu, the keys belong to the field.
        e.stopPropagation();
        if (e.key === "Enter") commit();
      }}
      className="numeric h-8 w-full rounded-control bg-tint-hover px-2 text-sm text-ink outline-none placeholder:text-ink-tertiary focus:bg-surface focus:shadow-[inset_0_0_0_1px_var(--accent)]"
    />
  );
}
