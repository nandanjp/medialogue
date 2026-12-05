import { useEffect, useState } from "react";
import { SearchX } from "lucide-react";
import { api } from "./api.ts";
import { navigate, searchPath, useCrumbs } from "./routing.ts";
import type { SearchResult } from "../../src/catalog/shared.ts";
import { POSTER_GRID, PosterCard } from "@/components/poster-row.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Button, EmptyState, ErrorState, LoadMore, Loading, Page, PageHeader, SearchField, Skeleton } from "@kujoforall/paper-ui";

/** Long enough to skip the letters of a word being typed, short enough to feel live. */
const DEBOUNCE_MS = 300;

type Results = { query: string; items: SearchResult[]; page: number; totalPages: number };

export function Search({ query }: { query: string }) {
  useCrumbs([{ label: "Search" }]);
  const [text, setText] = useState(query);
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const library = useLibraryKeys();

  // The address holds the query, so Back and a reload return to the same results.
  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === query) return;
    const timer = setTimeout(() => navigate(searchPath(trimmed), { replace: true }), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, query]);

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
        setResults({ query, items: page.results, page: page.page, totalPages: page.totalPages });
        setError(null);
      })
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
      .search(results.query, results.page + 1)
      .then((page) => {
        // A title can appear on two of TMDB's pages when its ranking shifts between requests.
        const seen = new Set(results.items.map((r) => `${r.kind}:${r.externalId}`));
        setResults({ ...results, items: [...results.items, ...page.results.filter((r) => !seen.has(`${r.kind}:${r.externalId}`))], page: page.page, totalPages: page.totalPages });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  };

  return (
    <Page>
      <PageHeader title="Search" lead="Find a show or film by its name, in English or its own language." />
      <SearchField
        value={text}
        onChange={setText}
        onKeyDown={(e) => {
          if (e.key === "Enter") navigate(searchPath(text.trim()), { replace: true });
        }}
        autoFocus
        size="lg"
        aria-label="Search shows and films"
        placeholder="Crash Landing on You, Frieren, Parasite…"
      />
      <div className="mt-8">
        {error !== null && results === null ? (
          <ErrorState title="Search isn't answering" description="TMDB didn't reply. It's usually back in a moment." detail={error} action={<Button onClick={() => navigate(searchPath(query), { replace: true })}>Try again</Button>} />
        ) : results === null && loading ? (
          <Loading label="Searching" className={POSTER_GRID}>
            {Array.from({ length: 10 }, (_, i) => (
              <Skeleton key={i} className="aspect-[2/3]" />
            ))}
          </Loading>
        ) : results !== null && results.items.length === 0 && !loading ? (
          <EmptyState icon={SearchX} title={`Nothing called “${results.query}”`} description="Try its original title, or fewer words." />
        ) : results !== null ? (
          <>
            <ul className={POSTER_GRID}>
              {results.items.map((r) => (
                <li key={`${r.kind}:${r.externalId}`}>
                  <PosterCard item={r} owned={library.has(r.kind, r.externalId)} onAdd={() => library.add(r.kind, r.externalId)} />
                </li>
              ))}
            </ul>
            <LoadMore className="mt-10" onLoad={more} loading={loading} hasMore={results.page < results.totalPages} label="Show more" endText={null} />
            <TmdbCredit />
          </>
        ) : null}
      </div>
    </Page>
  );
}
