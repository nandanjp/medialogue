import { useEffect, useState } from "react";
import { api } from "./api.ts";
import { SlidersHorizontal } from "lucide-react";
import { browsePath, Link, useCrumbs } from "./routing.ts";
import { Button } from "@/ui/button.tsx";
import type { DiscoverRow } from "../../src/discover/shared.ts";
import { PosterRow } from "@/components/poster-row.tsx";
import { TmdbCredit } from "@/components/tmdb-credit.tsx";
import { useLibraryKeys } from "@/lib/library-keys.ts";

export function Discover() {
  useCrumbs([{ label: "Discover" }]);
  const [rows, setRows] = useState<DiscoverRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const library = useLibraryKeys();

  useEffect(() => {
    api.discover().then(setRows, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-title text-ink">Discover</h1>
          <p className="mt-1 text-ink-secondary">What's airing and what people are watching. Press + to plan to watch it.</p>
        </div>
        <Button asChild>
          <Link href={browsePath({ kind: "kdrama", genres: [], from: null, to: null, airing: false, rating: null, sort: "popular" })}>
            <SlidersHorizontal />
            Browse with filters
          </Link>
        </Button>
      </div>
      {error !== null && (
        <p role="alert" className="mt-6 text-sm text-danger">
          {error}
        </p>
      )}
      {rows !== null && rows.length === 0 && <p className="mt-10 text-ink-secondary">The catalogue is unavailable right now. Try again shortly.</p>}
      <div className="mt-10">
        {rows?.map((row) => (
          <PosterRow key={row.key} title={row.title} subtitle={row.subtitle} items={row.items} inLibrary={library.has} onAdd={library.add} />
        ))}
      </div>
      {rows !== null && rows.length > 0 && <TmdbCredit />}
    </div>
  );
}
