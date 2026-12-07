import { useEffect, useState } from "react";
import { Filter, LayoutGrid, List, SlidersHorizontal, X } from "lucide-react";
import { api } from "./api.ts";
import { browsePath, navigate, searchPath, useCrumbs } from "./routing.ts";
import type { SearchResult } from "../../src/catalog/shared.ts";
import { BROWSE_KIND_LABELS, BROWSE_SORTS, browseType, THEMES, type BrowseFilters, type BrowseSort, type Genre, type ThemeKey } from "../../src/discover/shared.ts";
import { CalendarDay } from "@/components/calendar-day.tsx";
import { useAddMany } from "@/components/add-many.tsx";
import { TitleRows, useTitleView } from "@/components/title-rows.tsx";
import { KIND_GROUPS, KindChoice, useKindDraft } from "@/components/kind-choice.tsx";
import { POSTER_GRID } from "@/components/poster-row.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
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
  FilterChip,
  LoadMore,
  Loading,
  RankedListSkeleton,
  SearchField,
  Segmented,
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Switch,
  Text,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
  YearRangePicker,
  type YearRangePreset,
} from "@kujoforall/paper-ui";
import { errorMessage } from "@/lib/format.ts";

/* The catalogue (step 25): the whole of one kind, narrowed by genre, theme, years,
   airing and score, sorted, and shown as a ranked list (MyDramaList's: a still, the
   titles, the facts, the genres and a line of story) or as posters. Every See all on
   Discover opens here. On a wide screen the filters are chips in the toolbar; on a
   phone they are one Filters button, which opens them in a sheet. */

const SORT_LABELS: Record<BrowseSort, string> = { popular: "Most popular", rating: "Top rated", newest: "Newest", upcoming: "Coming soon" };
const SCORES = [6, 7, 8, 9];
const thisYear = new Date().getFullYear();
const YEAR_PRESETS: YearRangePreset[] = [
  { label: "This year", from: thisYear, to: thisYear },
  { label: "Last 5 years", from: thisYear - 4, to: thisYear },
  { label: "2010s", from: 2010, to: 2019 },
  { label: "2000s", from: 2000, to: 2009 },
];
/** TMDB's Animation genre, the same id for series and films. */
const ANIMATION = 16;

const narrowed = (f: BrowseFilters) => f.genres.length > 0 || f.themes.length > 0 || f.from !== null || f.to !== null || f.airing || f.rating !== null;
const cleared = (f: BrowseFilters): BrowseFilters => ({ ...f, genres: [], themes: [], from: null, to: null, airing: false, rating: null });
/** How many filters narrow it, for the phone's Filters button. */
const narrowing = (f: BrowseFilters) => f.genres.length + f.themes.length + (f.from !== null || f.to !== null ? 1 : 0) + (f.airing ? 1 : 0) + (f.rating !== null ? 1 : 0);

export function Browse({ filters }: { filters: BrowseFilters }) {
  const label = BROWSE_KIND_LABELS[filters.kind];
  useCrumbs([{ label: "Catalogue", href: "/catalogue" }, { label }]);
  const [view, setView] = useTitleView();
  const type = browseType(filters.kind);
  const query = browsePath(filters).split("?")[1]!;
  const set = (next: BrowseFilters) => navigate(browsePath(next), { replace: true });
  const patch = (p: Partial<BrowseFilters>) => set({ ...filters, ...p });

  const [genres, setGenres] = useState<Genre[]>([]);
  useEffect(() => {
    // A kind that is animated (anime) or excludes it (the dramas) has no use for Animation; films and all series keep it.
    const keep = (g: Genre) => g.id !== ANIMATION || filters.kind === "film" || filters.kind === "series";
    api.genres(type).then((all) => setGenres(all.filter(keep)), () => setGenres([]));
  }, [type, filters.kind]);

  const [results, setResults] = useState<{ query: string; items: SearchResult[]; page: number; totalPages: number } | null>(null);
  const many = useAddMany(results?.items ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .browse(query, 1, controller.signal)
      .then((page) => setResults({ query, items: page.results, page: page.page, totalPages: page.totalPages }))
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(e));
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
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  };

  const viewSwitch = (
    <Segmented
      label="View"
      value={view}
      onChange={setView}
      options={[
        { value: "list", label: "List", icon: <List />, iconOnly: true },
        { value: "grid", label: "Posters", icon: <LayoutGrid />, iconOnly: true },
      ]}
    />
  );
  const sortChip = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <FilterChip active={false} aria-label={`Sort, ${SORT_LABELS[filters.sort]}`}>
          {SORT_LABELS[filters.sort]}
        </FilterChip>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={filters.sort} onValueChange={(v) => patch({ sort: v as BrowseSort })}>
          {BROWSE_SORTS.map((s) => (
            <DropdownMenuRadioItem key={s} value={s}>
              {SORT_LABELS[s]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // By the page's width, not the window's: beside the sidebar a tablet's page is a phone's.
  const toolbar = (
    <>
    <CatalogueField />
    <div className="flex items-center gap-2 @3xl:hidden">
      <FilterSheet filters={filters} genres={genres} onApply={set} />
      <span className="flex-1" />
      {many.button}
      {sortChip}
      {viewSwitch}
    </div>
    <CollectionToolbar
      className="hidden @3xl:flex"
      filters={<FilterChips filters={filters} genres={genres} patch={patch} clear={() => set(cleared(filters))} />}
      view={
        <div className="flex items-center gap-2">
          {many.button}
          {sortChip}
          {viewSwitch}
        </div>
      }
    />
    </>
  );

  return (
    <CollectionLayout title={label} lead="The whole catalogue, narrowed and sorted as you choose, or search it by name. Press + to plan to watch." toolbar={toolbar} stickyTop="top-11">
      {error !== null && results === null ? (
        <ErrorState title="TMDB isn't answering" description="It's usually back in a moment." detail={error} action={<Button onClick={() => navigate(browsePath(filters), { replace: true })}>Try again</Button>} />
      ) : results === null ? (
        view === "list" ? (
          <RankedListSkeleton count={8} imageShape="wide" imageSize="lg" label="Loading titles" />
        ) : (
          <Loading label="Loading titles" className={POSTER_GRID}>
            {Array.from({ length: 10 }, (_, i) => (
              <Skeleton key={i} className="aspect-[2/3]" />
            ))}
          </Loading>
        )
      ) : results.items.length === 0 && !loading ? (
        <EmptyState icon={Filter} title="Nothing matches all of that" description="Try fewer filters." action={narrowed(filters) ? <Button onClick={() => set(cleared(filters))}>Clear filters</Button> : undefined} />
      ) : (
        <>
          <div className={cn("transition-opacity duration-(--duration-fast)", loading && results.query !== query && "opacity-50")}>
            <TitleRows
              label={label}
              items={results.items}
              selection={many.selection}
              view={view}
              numbered={filters.sort === "popular" || filters.sort === "rating"}
              // Newest and coming soon are ordered by date, so the date stands where a rank would.
              marker={filters.sort === "newest" || filters.sort === "upcoming" ? (item) => <CalendarDay date={item.firstAired} /> : undefined}
            />
          </div>
          <LoadMore className="mt-10" onLoad={more} loading={loading} hasMore={results.page < results.totalPages} label="Show more" endText={null} />
          <TmdbCredit />
        </>
      )}
      {many.bar}
    </CollectionLayout>
  );
}

/** On a wide screen: each filter a chip, applied as it is chosen. */
function FilterChips({ filters, genres, patch, clear }: { filters: BrowseFilters; genres: Genre[]; patch: (p: Partial<BrowseFilters>) => void; clear: () => void }) {
  const type = browseType(filters.kind);
  const chosenGenres = genres.filter((g) => filters.genres.includes(g.id)).map((g) => g.name);
  const chosenThemes = THEMES.filter((t) => filters.themes.includes(t.key)).map((t) => t.label);
  const picked = [...chosenGenres, ...chosenThemes];
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <FilterChip active>{BROWSE_KIND_LABELS[filters.kind]}</FilterChip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-48">
          <DropdownMenuRadioGroup
            value={filters.kind}
            // Genres differ between series and films, so changing between them lets go of them.
            onValueChange={(k) => {
              const kind = k as BrowseFilters["kind"];
              patch({ kind, genres: browseType(kind) === type ? filters.genres : [], airing: browseType(kind) === "tv" && filters.airing });
            }}
          >
            {KIND_GROUPS.map((group, i) => (
              <div key={group.label}>
                {i > 0 && <DropdownMenuSeparator />}
                <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
                {group.kinds.map((k) => (
                  <DropdownMenuRadioItem key={k.kind} value={k.kind}>
                    {k.label}
                  </DropdownMenuRadioItem>
                ))}
              </div>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <FilterChip active={picked.length > 0}>{picked.length === 0 ? "Genres and themes" : picked.length <= 2 ? picked.join(", ") : `${picked.length} chosen`}</FilterChip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-[28rem] w-64 overflow-y-auto">
          <DropdownMenuLabel>Themes</DropdownMenuLabel>
          {THEMES.map((t) => (
            <DropdownMenuCheckboxItem
              key={t.key}
              checked={filters.themes.includes(t.key)}
              disabled={!filters.themes.includes(t.key) && filters.themes.length >= 3}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={(on) => patch({ themes: on ? [...filters.themes, t.key] : filters.themes.filter((x) => x !== t.key) })}
            >
              {t.label}
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Genres</DropdownMenuLabel>
          {genres.map((g) => (
            <DropdownMenuCheckboxItem
              key={g.id}
              checked={filters.genres.includes(g.id)}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={(on) => patch({ genres: on ? [...filters.genres, g.id] : filters.genres.filter((x) => x !== g.id) })}
            >
              {g.name}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <YearRangePicker
        from={filters.from}
        to={filters.to}
        onChange={(from, to) => patch({ from, to })}
        presets={YEAR_PRESETS}
        trigger={<FilterChip active={filters.from !== null || filters.to !== null}>{yearsLabel(filters)}</FilterChip>}
      />
      {type === "tv" && (
        <Toggle variant="secondary" size="sm" pressed={filters.airing} onPressedChange={(airing) => patch({ airing })}>
          Airing now
        </Toggle>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <FilterChip active={filters.rating !== null}>{filters.rating === null ? "Any score" : `${filters.rating}+ score`}</FilterChip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup value={String(filters.rating ?? "")} onValueChange={(v) => patch({ rating: v === "" ? null : Number(v) })}>
            <DropdownMenuRadioItem value="">Any score</DropdownMenuRadioItem>
            {SCORES.map((r) => (
              <DropdownMenuRadioItem key={r} value={String(r)}>
                {r}+ out of 10
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {narrowed(filters) && (
        <Button variant="ghost" size="sm" className="text-ink-secondary" onClick={clear}>
          <X />
          Clear
        </Button>
      )}
    </>
  );
}

const yearsLabel = (f: BrowseFilters) => (f.from === null && f.to === null ? "Any year" : f.from === f.to ? String(f.from) : `${f.from ?? "…"}–${f.to ?? "now"}`);

/** On a phone: one Filters button, opening every filter in a sheet; nothing changes until Show. */
function FilterSheet({ filters, genres, onApply }: { filters: BrowseFilters; genres: Genre[]; onApply: (f: BrowseFilters) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const kind = useKindDraft(filters.kind, false);
  const count = narrowing(filters);
  const tv = browseType(kind.chosen ?? filters.kind) === "tv";
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraft(filters);
          kind.reset();
        }
      }}
    >
      <Button onClick={() => setOpen(true)} aria-label={count === 0 ? "Filters" : `Filters, ${count} chosen`}>
        <SlidersHorizontal />
        Filters
        {count > 0 && <span className="rounded-full bg-accent-solid px-1.5 text-caption text-accent-ink tabular-nums">{count}</span>}
      </Button>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
        </SheetHeader>
        <SheetBody className="grid content-start gap-6">
          <KindChoice draft={kind} everything={false} />
          <Chips label="Themes" values={THEMES.map((t) => ({ value: t.key, label: t.label }))} chosen={draft.themes} max={3} onChange={(themes) => setDraft({ ...draft, themes: themes as ThemeKey[] })} />
          <Chips
            label="Genres"
            values={genres.map((g) => ({ value: String(g.id), label: g.name }))}
            chosen={draft.genres.map(String)}
            onChange={(ids) => setDraft({ ...draft, genres: ids.map(Number) })}
          />
          <div className="grid gap-2">
            <Text size="sm" tone="secondary" className="font-medium">
              Years
            </Text>
            <YearRangePicker from={draft.from} to={draft.to} onChange={(from, to) => setDraft({ ...draft, from, to })} presets={YEAR_PRESETS} />
          </div>
          <div className="grid gap-2">
            <Text size="sm" tone="secondary" className="font-medium">
              Score
            </Text>
            <Segmented
              label="Score"
              value={String(draft.rating ?? "")}
              onChange={(v) => setDraft({ ...draft, rating: v === "" ? null : Number(v) })}
              options={[{ value: "", label: "Any" }, ...SCORES.map((s) => ({ value: String(s), label: `${s}+` }))]}
            />
          </div>
          {tv && (
            <label className="flex items-center justify-between gap-3 text-sm">
              Airing now
              <Switch checked={draft.airing} onCheckedChange={(airing) => setDraft({ ...draft, airing })} />
            </label>
          )}
        </SheetBody>
        <SheetFooter>
          <Button variant="ghost" onClick={() => setDraft(cleared(draft))}>
            Clear
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setOpen(false);
              const next = kind.chosen ?? filters.kind;
              // Genres differ between series and films, so changing between them lets go of them.
              onApply({ ...draft, kind: next, genres: browseType(next) === browseType(filters.kind) ? draft.genres : [], airing: browseType(next) === "tv" && draft.airing });
            }}
          >
            Show results
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/** Several chosen from many, as chips that wrap. */
function Chips({ label, values, chosen, max, onChange }: { label: string; values: { value: string; label: string }[]; chosen: string[]; max?: number; onChange: (chosen: string[]) => void }) {
  return (
    <div className="grid gap-2">
      <Text size="sm" tone="secondary" className="font-medium">
        {label}
        {max !== undefined && <span className="font-normal"> · up to {max}</span>}
      </Text>
      <ToggleGroup type="multiple" variant="secondary" value={chosen} onValueChange={(next) => (max === undefined || next.length <= max) && onChange(next)} aria-label={label} className="flex flex-wrap justify-start gap-2">
        {values.map((v) => (
          <ToggleGroupItem key={v.value} value={v.value} className="px-3">
            {v.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** Long enough to skip the letters of a word being typed. */
const TYPING_MS = 350;

/* The catalogue's search: typing a name turns the page into what is found by it
   (the search half of the catalogue); emptying it there comes back here. */
function CatalogueField() {
  const [text, setText] = useState("");
  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === "") return;
    const timer = setTimeout(() => navigate(searchPath(trimmed)), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <SearchField
      value={text}
      onChange={setText}
      onKeyDown={(e) => {
        if (e.key === "Enter" && text.trim() !== "") navigate(searchPath(text.trim()));
      }}
      aria-label="Search the catalogue by name"
      placeholder="Search by name: Crash Landing on You, Frieren, Song Kang…"
      className="mb-2"
    />
  );
}
