import { useEffect, useMemo, useState } from "react";
import { Globe, PenLine, Search as SearchIcon } from "lucide-react";
import { api } from "./api.ts";
import { Link, navigate, reviewPath, useCrumbs } from "./routing.ts";
import type { ReviewSummary } from "../../src/reviews/shared.ts";
import { Poster } from "@/components/poster.tsx";
import { SortTh, useSorted } from "@/components/sort.tsx";
import { Stars } from "@/components/stars.tsx";
import { TitleLabel } from "@/components/title-label.tsx";
import { AnimatedHeight } from "@/ui/animated-height.tsx";
import { Badge } from "@/ui/badge.tsx";
import { ClickableRow, Table, Td, Th } from "@/ui/table.tsx";

type SortKey = "title" | "rating" | "written" | "updated";
const VALUE: Record<SortKey, (r: ReviewSummary) => string | number | null> = {
  title: (r) => `${r.title.name.toLocaleLowerCase()} ${String(r.season ?? 0).padStart(4, "0")}`,
  rating: (r) => r.rating,
  written: (r) => Date.parse(r.createdAt),
  updated: (r) => Date.parse(r.updatedAt),
};

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export function Reviews() {
  useCrumbs([{ label: "Reviews" }]);
  const [reviews, setReviews] = useState<ReviewSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    api.reviews().then(setReviews, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const words = query.trim().toLocaleLowerCase();
  const shown = useMemo(
    () => (reviews ?? []).filter((r) => words === "" || `${r.title.name} ${r.verdict} ${r.excerpt}`.toLocaleLowerCase().includes(words)),
    [reviews, words],
  );
  const { sorted, sort, setSort } = useSorted<ReviewSummary, SortKey>(shown, VALUE, { key: "updated", dir: "desc" });

  return (
    <div>
      <h1 className="text-title text-ink">Reviews</h1>

      <label className="relative mt-6 block max-w-sm">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-tertiary" />
        <input
          aria-label="Search your reviews"
          placeholder="Search titles and what you wrote"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-8 w-full rounded-control bg-tint-hover pr-2.5 pl-8 text-sm outline-none placeholder:text-ink-tertiary hover:bg-tint-active focus:bg-surface focus:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_3px_var(--accent-tint)]"
        />
      </label>

      {error !== null && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}

      {reviews !== null && (
        <p className="numeric mt-3 text-sm text-ink-secondary">
          <b className="font-medium text-ink">{words === "" ? `${reviews.length} review${reviews.length === 1 ? "" : "s"}` : `${shown.length} of ${reviews.length}`}</b>
        </p>
      )}

      {reviews !== null && (
        <AnimatedHeight className="mt-4">
          {reviews.length === 0 ? (
            <p className="flex items-center gap-2 py-10 text-ink-secondary">
              <PenLine className="size-4" />
              No reviews yet. Open a title and press “Write a review”, or <Link href="/library" className="underline underline-offset-2">start from your library</Link>.
            </p>
          ) : shown.length === 0 ? (
            <p className="py-10 text-ink-secondary">Nothing matches “{query}”.</p>
          ) : (
            <div className="@container">
              <Table>
                <thead>
                  <tr>
                    <Th className="w-px" aria-label="Poster" />
                    <SortTh label="Title" k="title" first="asc" sort={sort} onSort={setSort} />
                    <SortTh label="Rating" k="rating" sort={sort} onSort={setSort} className="@max-md:hidden" />
                    <Th className="w-full @max-xl:hidden">Verdict</Th>
                    <SortTh label="Written" k="written" sort={sort} onSort={setSort} className="@max-3xl:hidden" />
                    <SortTh label="Updated" k="updated" sort={sort} onSort={setSort} className="@max-2xl:hidden" />
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((r) => (
                    <ClickableRow key={`${r.title.kind}:${r.title.externalId}:${r.season ?? ""}`} onOpen={() => navigate(reviewPath(r.title.kind, r.title.externalId, r.season))}>
                      <Td className="w-px min-w-0 p-1.5">
                        <Poster path={r.title.posterPath} alt="" size="w185" className="w-9 rounded-[3px]" />
                      </Td>
                      <Td className="min-w-48">
                        <p className="font-medium text-ink">{r.title.name}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-caption text-ink-secondary">
                          <TitleLabel title={r.title} size="sm" />
                          {r.season !== null && <span>Season {r.season}</span>}
                          {r.visibility === "public" && (
                            <Badge color="green" size="sm">
                              <Globe />
                              Public
                            </Badge>
                          )}
                          {r.rating !== null && <Stars rating={r.rating} className="@md:hidden" />}
                        </p>
                        {/* On a narrow table the verdict column is gone; it goes here instead. */}
                        {r.verdict !== "" && <p className="mt-1 text-sm text-ink-secondary @xl:hidden">{r.verdict}</p>}
                      </Td>
                      <Td className="min-w-0 whitespace-nowrap @max-md:hidden">{r.rating !== null ? <Stars rating={r.rating} /> : <span className="text-ink-tertiary">—</span>}</Td>
                      <Td className="min-w-56 @max-xl:hidden">
                        {r.verdict !== "" && <p className="font-medium text-ink">{r.verdict}</p>}
                        {r.excerpt !== "" && <p className="mt-0.5 line-clamp-2 text-caption text-ink-secondary">{r.excerpt}</p>}
                      </Td>
                      <Td className="numeric min-w-0 whitespace-nowrap text-ink-secondary @max-3xl:hidden">{day(r.createdAt)}</Td>
                      <Td className="numeric min-w-0 whitespace-nowrap text-ink-tertiary @max-2xl:hidden">{day(r.updatedAt)}</Td>
                    </ClickableRow>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </AnimatedHeight>
      )}
    </div>
  );
}
