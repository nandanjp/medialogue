import { useEffect, useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import { api } from "./api.ts";
import { Link, navigate, searchPath, titlePath, useCrumbs } from "./routing.ts";
import type { SearchResult } from "../../src/catalog/shared.ts";
import { Poster } from "@/components/poster.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { Button } from "@/ui/button.tsx";
import { Input } from "@/ui/input.tsx";

/** Long enough to skip the letters of a word being typed, short enough to feel live. */
const DEBOUNCE_MS = 300;

type Results = { query: string; items: SearchResult[]; page: number; totalPages: number };

export function Search({ query }: { query: string }) {
  useCrumbs([{ label: "Search" }]);
  const [text, setText] = useState(query);
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    <div>
      <h1 className="text-title text-ink">Search</h1>
      <p className="mt-1 text-ink-secondary">Find a show or film by its name, in English or its own language.</p>

      <label className="relative mt-6 block">
        <span className="sr-only">Search shows and films</span>
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-tertiary" />
        <Input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") navigate(searchPath(text.trim()), { replace: true });
          }}
          autoFocus
          placeholder="Crash Landing on You, Frieren, Parasite…"
          className="h-10 pl-9 text-body"
        />
      </label>

      {error !== null && (
        <p role="alert" className="mt-6 text-sm text-danger">
          {error}
        </p>
      )}

      {results !== null && results.items.length === 0 && !loading && error === null && (
        <p className="mt-10 text-ink-secondary">Nothing called “{results.query}”. Try its original title, or fewer words.</p>
      )}

      {results !== null && results.items.length > 0 && (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5">
          {results.items.map((r) => (
            <li key={`${r.kind}:${r.externalId}`}>
              <Link href={titlePath(r.kind, r.externalId)} className="group block rounded-surface focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
                <Poster path={r.posterPath} alt="" size="w342" className="transition-[transform,box-shadow] duration-150 ease-out-notion group-hover:-translate-y-0.5 group-hover:shadow-md" />
                <p className="mt-2 line-clamp-2 text-sm font-medium text-ink">{r.name}</p>
                <p className="mt-1 flex items-center gap-1.5 text-caption text-ink-secondary">
                  <TitleLabel title={r} size="sm" />
                  {r.year !== null && <span className="numeric">{r.year}</span>}
                </p>
              </Link>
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
