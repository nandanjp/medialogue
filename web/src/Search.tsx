import { useEffect, useMemo, useState } from "react";
import { LayoutGrid, List, SearchX, SlidersHorizontal, User, X } from "lucide-react";
import { api } from "./api.ts";
import { Link, navigate, NO_SEARCH_FILTERS, personPath, searchPath, useCrumbs, type SearchFilters } from "./routing.ts";
import { labelFor, tmdbImage, type CatalogKind, type PersonResult, type SearchResult } from "../../src/catalog/shared.ts";
import { useAddMany } from "@/components/add-many.tsx";
import { TitleRows, useTitleView } from "@/components/title-rows.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { POSTER_GRID } from "@/components/poster-row.tsx";
import {
  Button,
  CollectionToolbar,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  FilterChip,
  IconTile,
  Image,
  LoadMore,
  Loading,
  Page,
  PageHeader,
  ProgressBar,
  RankedList,
  RankedListSkeleton,
  SearchField,
  Section,
  Segmented,
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  StickyBar,
  Text,
  ToggleGroup,
  ToggleGroupItem,
  YearRangePicker,
} from "@kujoforall/paper-ui";
import { errorMessage, formatCount } from "@/lib/format.ts";

/* Search (step 26), with the catalogue's tools: the titles TMDB finds by name, as the
   catalogue's list or posters, narrowed by type, kind and years and ordered by
   relevance, score or date; the people it finds apart, above them. TMDB's search
   takes a name and nothing else, so the narrowing is over what has been found, and
   Show more finds more. On a phone the filters are a sheet, as in the catalogue. */

/** Long enough to skip the letters of a word being typed, short enough to feel live. */
const DEBOUNCE_MS = 300;
const PEOPLE_SHOWN = 4;
/** While narrowed, found titles it fetches on for by itself, and how many of TMDB's pages it will go to. */
const ENOUGH = 10;
const AUTO_PAGES = 5;
const SORT_LABELS: Record<SearchFilters["sort"], string> = { relevance: "Best match", rating: "Top rated", newest: "Newest" };
const TYPE_LABELS: Record<SearchFilters["type"], string> = { all: "Series and films", tv: "Series", movie: "Films" };

type Results = { query: string; items: SearchResult[]; people: PersonResult[]; page: number; totalPages: number };

/** A kind among what was found, and whether it is series, films or both (anime can be either). */
type Kind = { label: string; of: Set<CatalogKind> };
/** The kinds a type offers: a series type has no films' kinds. */
const offered = (kinds: Kind[], type: SearchFilters["type"]) => kinds.filter((k) => type === "all" || k.of.has(type));
/** A new type, dropping any chosen kind it does not offer, so the two cannot rule everything out. */
const withType = (f: SearchFilters, type: SearchFilters["type"], kinds: Kind[]): SearchFilters => {
  const keep = new Set(offered(kinds, type).map((k) => k.label));
  return { ...f, type, labels: f.labels.filter((l) => keep.has(l)) };
};

const narrowed = (f: SearchFilters) => f.type !== "all" || f.labels.length > 0 || f.from !== null || f.to !== null;
const narrowing = (f: SearchFilters) => (f.type !== "all" ? 1 : 0) + f.labels.length + (f.from !== null || f.to !== null ? 1 : 0);

/** What is shown of what was found: narrowed and ordered as asked. */
function apply(items: SearchResult[], f: SearchFilters): SearchResult[] {
  const kept = items.filter(
    (r) =>
      (f.type === "all" || r.kind === f.type) &&
      (f.labels.length === 0 || f.labels.includes(labelFor(r))) &&
      (f.from === null || (r.year !== null && r.year >= f.from)) &&
      (f.to === null || (r.year !== null && r.year <= f.to)),
  );
  if (f.sort === "rating") return [...kept].sort((a, b) => (b.votes >= 10 ? (b.score ?? 0) : 0) - (a.votes >= 10 ? (a.score ?? 0) : 0));
  if (f.sort === "newest") return [...kept].sort((a, b) => (b.firstAired ?? "").localeCompare(a.firstAired ?? ""));
  return kept;
}

export function Search({ query, filters }: { query: string; filters: SearchFilters }) {
  useCrumbs([{ label: "Catalogue", href: "/catalogue" }, { label: `“${query}”` }]);
  const [text, setText] = useState(query);
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useTitleView();
  const set = (f: SearchFilters) => navigate(searchPath(query, f), { replace: true });

  // The address holds the query, so Back and a reload return to the same results.
  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === query) return;
    const timer = setTimeout(() => navigate(searchPath(trimmed, filters), { replace: true }), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, query, filters]);

  useEffect(() => {
    if (query === "") {
      setResults(null);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    api
      .search(query, 1, controller.signal)
      .then((page) => {
        setResults({ query, items: page.results, people: page.people ?? [], page: page.page, totalPages: page.totalPages });
        setError(null);
      })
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
      .search(results.query, results.page + 1)
      .then((page) => {
        // A title can appear on two of TMDB's pages when its ranking shifts between requests.
        const seen = new Set(results.items.map((r) => `${r.kind}:${r.externalId}`));
        setResults({ ...results, items: [...results.items, ...page.results.filter((r) => !seen.has(`${r.kind}:${r.externalId}`))], page: page.page, totalPages: page.totalPages });
      })
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  };

  const shown = useMemo(() => (results === null ? [] : apply(results.items, filters)), [results, filters]);
  const many = useAddMany(shown);
  // Narrowed to a few, it fetches on by itself, up to a few of TMDB's pages, so a filter is not
  // judged on the first twenty found alone. Further is Show more's.
  useEffect(() => {
    if (results === null || loading || !narrowed(filters) || shown.length >= ENOUGH || results.page >= Math.min(results.totalPages, AUTO_PAGES)) return;
    more();
  }, [results, loading, filters, shown.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // The kinds among what was found: the kind filter offers only those.
  const labels = useMemo(() => {
    const kinds = new Map<string, Set<CatalogKind>>();
    for (const r of results?.items ?? []) kinds.set(labelFor(r), (kinds.get(labelFor(r)) ?? new Set()).add(r.kind));
    return [...kinds].map(([label, of]) => ({ label, of }));
  }, [results]);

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
        <DropdownMenuRadioGroup value={filters.sort} onValueChange={(v) => set({ ...filters, sort: v as SearchFilters["sort"] })}>
          {(Object.keys(SORT_LABELS) as SearchFilters["sort"][]).map((s) => (
            <DropdownMenuRadioItem key={s} value={s}>
              {SORT_LABELS[s]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <Page>
      <PageHeader title="Catalogue" lead="Found by name, in English or its own language. Empty the search to browse instead." />
      <div className="relative">
        <SearchField
          value={text}
          onChange={setText}
          onKeyDown={(e) => {
            if (e.key === "Enter") navigate(searchPath(text.trim(), filters), { replace: true });
          }}
          autoFocus
          size="lg"
          aria-label="Search shows, films and people"
          placeholder="Crash Landing on You, Frieren, Song Kang…"
        />
        {/* A new search over results already shown: a band slides under the field, the old results stay until the new arrive. */}
        {loading && results !== null && <ProgressBar label="Searching" size="sm" className="absolute inset-x-2 -bottom-2" />}
      </div>
      {results !== null && results.items.length > 0 && (
        <StickyBar top="top-11" className="-mx-2 mt-4 px-2 py-2">
          {/* By the page's width, not the window's: beside the sidebar a tablet's page is a phone's. */}
          <div className="flex items-center gap-2 @2xl:hidden">
              <FilterSheet filters={filters} labels={labels} onApply={set} />
              <span className="flex-1" />
              {many.button}
              {sortChip}
              {viewSwitch}
            </div>
            <CollectionToolbar
              className="hidden @2xl:flex"
              filters={<FilterChips filters={filters} labels={labels} onChange={set} />}
              view={
                <div className="flex items-center gap-2">
                  {many.button}
                  {sortChip}
                  {viewSwitch}
                </div>
              }
            />
        </StickyBar>
      )}
      <div className="mt-6 grid gap-12">
        {error !== null && results === null ? (
          <ErrorState title="Search isn't answering" description="TMDB didn't reply. It's usually back in a moment." detail={error} action={<Button onClick={() => navigate(searchPath(query, filters), { replace: true })}>Try again</Button>} />
        ) : results === null && loading ? (
          view === "list" ? (
            <RankedListSkeleton count={6} imageShape="wide" imageSize="lg" label="Searching" />
          ) : (
            <Loading label="Searching" className={POSTER_GRID}>
              {Array.from({ length: 10 }, (_, i) => (
                <Skeleton key={i} className="aspect-[2/3]" />
              ))}
            </Loading>
          )
        ) : results !== null && results.items.length === 0 && results.people.length === 0 && !loading ? (
          <EmptyState icon={SearchX} title={`Nothing called “${results.query}”`} description="Try its original title, or fewer words." />
        ) : results !== null ? (
          <>
            {results.people.length > 0 && filters.type === "all" && <People people={results.people} />}
            {shown.length === 0 && narrowed(filters) ? (
              <EmptyState compact icon={SearchX} title="Nothing found matches all of that" description="Try fewer filters, or other words." action={<Button onClick={() => set({ ...NO_SEARCH_FILTERS, sort: filters.sort })}>Clear filters</Button>} />
            ) : (
              shown.length > 0 && (
                <Section title="Titles" icon={<IconTile icon={LayoutGrid} color="blue" />} description={narrowed(filters) ? `${formatCount(shown.length, "match", "matches")} among the first ${results.items.length} results${results.page < results.totalPages ? "; Show more looks further" : ""}` : undefined}>
                  <TitleRows label={`Titles called “${results.query}”`} items={shown} view={view} selection={many.selection} />
                </Section>
              )
            )}
            <LoadMore onLoad={more} loading={loading} hasMore={results.page < results.totalPages} label="Show more" endText={null} />
            <TmdbCredit />
          </>
        ) : null}
      </div>
      {many.bar}
    </Page>
  );
}

/** The people a search found, apart from the titles: a few, with their photo and what they are known for. */
function People({ people }: { people: PersonResult[] }) {
  return (
    <Section title="People" icon={<IconTile icon={User} color="purple" />}>
      <RankedList
        label="People"
        numbered={false}
        imageShape="square"
        link={Link}
        className="@3xl:grid-cols-2"
        items={people.slice(0, PEOPLE_SHOWN).map((p) => ({
          key: String(p.id),
          href: personPath(p.id),
          title: p.name,
          image: <Image src={p.profilePath === null ? null : tmdbImage(p.profilePath, "w185")} alt="" icon={<User />} className="rounded-full" />,
          meta: (
            <>
              {p.department !== "" && <span>{p.department}</span>}
              {p.knownFor.length > 0 && <span className="text-ink-tertiary">· {p.knownFor.join(", ")}</span>}
            </>
          ),
        }))}
      />
    </Section>
  );
}

const yearsLabel = (f: SearchFilters) => (f.from === null && f.to === null ? "Any year" : f.from === f.to ? String(f.from) : `${f.from ?? "…"}–${f.to ?? "now"}`);

/** On a wide screen: each filter a chip, applied as it is chosen. */
function FilterChips({ filters, labels, onChange }: { filters: SearchFilters; labels: Kind[]; onChange: (f: SearchFilters) => void }) {
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <FilterChip active={filters.type !== "all"}>{TYPE_LABELS[filters.type]}</FilterChip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup value={filters.type} onValueChange={(v) => onChange(withType(filters, v as SearchFilters["type"], labels))}>
            {(Object.keys(TYPE_LABELS) as SearchFilters["type"][]).map((t) => (
              <DropdownMenuRadioItem key={t} value={t}>
                {TYPE_LABELS[t]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <FilterChip active={filters.labels.length > 0}>{filters.labels.length === 0 ? "Any kind" : filters.labels.length <= 2 ? filters.labels.join(", ") : `${filters.labels.length} kinds`}</FilterChip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {offered(labels, filters.type).map(({ label: l }) => (
            <DropdownMenuCheckboxItem
              key={l}
              checked={filters.labels.includes(l)}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={(on) => onChange({ ...filters, labels: on ? [...filters.labels, l] : filters.labels.filter((x) => x !== l) })}
            >
              {l}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <YearRangePicker from={filters.from} to={filters.to} onChange={(from, to) => onChange({ ...filters, from, to })} trigger={<FilterChip active={filters.from !== null || filters.to !== null}>{yearsLabel(filters)}</FilterChip>} />
      {narrowed(filters) && (
        <Button variant="ghost" size="sm" className="text-ink-secondary" onClick={() => onChange({ ...NO_SEARCH_FILTERS, sort: filters.sort })}>
          <X />
          Clear
        </Button>
      )}
    </>
  );
}

/** On a phone: one Filters button, opening the filters in a sheet; nothing changes until Show. */
function FilterSheet({ filters, labels, onApply }: { filters: SearchFilters; labels: Kind[]; onApply: (f: SearchFilters) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const count = narrowing(filters);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDraft(filters);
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
          <div className="grid gap-2">
            <Text size="sm" tone="secondary" className="font-medium">
              Type
            </Text>
            <Segmented
              label="Type"
              value={draft.type}
              onChange={(type) => setDraft(withType(draft, type, labels))}
              options={(Object.keys(TYPE_LABELS) as SearchFilters["type"][]).map((t) => ({ value: t, label: t === "all" ? "Both" : TYPE_LABELS[t] }))}
            />
          </div>
          <div className="grid gap-2">
            <Text size="sm" tone="secondary" className="font-medium">
              Kind
            </Text>
            <ToggleGroup type="multiple" variant="secondary" value={draft.labels} onValueChange={(next) => setDraft({ ...draft, labels: next })} aria-label="Kind" className="flex flex-wrap justify-start gap-2">
              {offered(labels, draft.type).map(({ label: l }) => (
                <ToggleGroupItem key={l} value={l} className="px-3">
                  {l}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="grid gap-2">
            <Text size="sm" tone="secondary" className="font-medium">
              Years
            </Text>
            <YearRangePicker from={draft.from} to={draft.to} onChange={(from, to) => setDraft({ ...draft, from, to })} />
          </div>
        </SheetBody>
        <SheetFooter>
          <Button variant="ghost" onClick={() => setDraft({ ...NO_SEARCH_FILTERS, sort: draft.sort })}>
            Clear
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setOpen(false);
              onApply(draft);
            }}
          >
            Show results
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
