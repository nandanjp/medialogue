import { useCallback, useEffect, useMemo, useState } from "react";
import { PenLine } from "lucide-react";
import { api } from "./api.ts";
import { navigate, reviewPath, useCrumbs } from "./routing.ts";
import { MAX_VERDICT, type ReviewSummary, type Visibility } from "../../src/reviews/shared.ts";
import { labelFor, tmdbImage } from "../../src/catalog/shared.ts";
import { coverSrc } from "@/components/cover-picker.tsx";
import { LABEL_COLOURS } from "@/components/title-label.tsx";
import { useSavedViews } from "@/lib/saved-views.ts";
import { Button, Database, EmptyState, ErrorState, Loading, Page, PageHeader, Skeleton, useToast } from "@kujoforall/paper-ui";
import { newView, type Property, type Row, type Value, type View } from "@kujoforall/paper-ui/lib/database";

/* Your reviews as the kit's database: a table, covers and a list, each with its
   own filter and sort, kept in this browser. The title and dates are the
   server's; the rating, the verdict and who can read it are edited in place and
   saved as they change. A row opens the review. */

const LABELS = Object.keys(LABEL_COLOURS).concat("Series");

const PROPERTIES: Property[] = [
  { id: "title", name: "Review", type: "title", readOnly: true },
  { id: "rating", name: "Rating", type: "number" },
  { id: "verdict", name: "Verdict", type: "text" },
  { id: "visibility", name: "Who can read it", type: "select", options: [
    { id: "private", name: "Only you", color: "gray" },
    { id: "public", name: "Public", color: "green" },
  ] },
  { id: "kind", name: "Kind", type: "select", readOnly: true, options: LABELS.map((l) => ({ id: l, name: l, color: LABEL_COLOURS[l] ?? "gray" })) },
  { id: "written", name: "Written", type: "date", readOnly: true },
  { id: "updated", name: "Updated", type: "date", readOnly: true },
];

const keyOf = (r: ReviewSummary) => `${r.title.kind}:${r.title.externalId}:${r.season ?? ""}`;

const toRow = (r: ReviewSummary): Row => ({
  id: keyOf(r),
  cover: coverSrc(r.header) ?? (r.title.posterPath === null ? null : tmdbImage(r.title.posterPath, "w342")),
  values: {
    title: r.season === null ? r.title.name : `${r.title.name} · Season ${r.season}`,
    rating: r.rating,
    verdict: r.verdict,
    visibility: r.visibility,
    kind: labelFor(r.title),
    written: r.createdAt.slice(0, 10),
    updated: r.updatedAt.slice(0, 10),
  },
});

const DEFAULT_VIEWS = (): View[] => [
  { ...newView("table", PROPERTIES, "table", "All"), sort: [{ property: "updated", direction: "desc" }], hidden: ["written"] },
  { ...newView("gallery", PROPERTIES, "covers", "Covers"), hidden: ["written", "updated", "kind", "visibility"] },
  { ...newView("list", PROPERTIES, "list", "List"), hidden: ["written", "kind"] },
];

/** A rating as the server keeps it: half stars from 0.5 to 5, or none. Anything else is put back. */
function ratingOf(value: Value): number | null | undefined {
  if (value === null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0.5 || n > 5) return undefined;
  return Math.round(n * 2) / 2;
}

export function Reviews() {
  useCrumbs([{ label: "Reviews" }]);
  const toast = useToast();
  const [reviews, setReviews] = useState<ReviewSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [views, setViews] = useSavedViews("medialogue-review-views", DEFAULT_VIEWS);

  const load = useCallback(() => {
    setError(null);
    api.reviews().then(setReviews, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(load, [load]);

  const rows = useMemo(() => (reviews ?? []).map(toRow), [reviews]);

  /** A rating, a verdict or who can read it, changed in place: shown at once, saved, put back if the server says no. */
  const onRowsChange = (next: Row[]) => {
    for (const row of next) {
      const before = rows.find((r) => r.id === row.id);
      const review = reviews?.find((r) => keyOf(r) === row.id);
      if (before === undefined || review === undefined) continue;
      const change: { rating?: number | null; verdict?: string; visibility?: Visibility } = {};
      if (row.values.rating !== before.values.rating) {
        const rating = ratingOf(row.values.rating ?? null);
        if (rating === undefined) {
          toast({ tone: "error", message: "A rating is from 0.5 to 5, in halves." });
          continue;
        }
        change.rating = rating;
      }
      if (row.values.verdict !== before.values.verdict) change.verdict = String(row.values.verdict ?? "").slice(0, MAX_VERDICT);
      if (row.values.visibility !== before.values.visibility && (row.values.visibility === "private" || row.values.visibility === "public")) change.visibility = row.values.visibility;
      if (Object.keys(change).length === 0) continue;

      setReviews((all) => all!.map((r) => (keyOf(r) === row.id ? { ...r, ...change } : r)));
      api.saveReviewDetails(review.title.kind, review.title.externalId, review.season, change).then(
        (kept) => setReviews((all) => all!.map((r) => (keyOf(r) === row.id ? { ...r, ...kept } : r))),
        (e: unknown) => {
          setReviews((all) => all!.map((r) => (keyOf(r) === row.id ? review : r)));
          toast({ tone: "error", message: `${review.title.name} could not be saved: ${e instanceof Error ? e.message : String(e)}` });
        },
      );
    }
  };

  const count = reviews?.length ?? 0;
  return (
    <Page>
      <PageHeader title="Reviews" lead={reviews === null ? undefined : `${count} review${count === 1 ? "" : "s"}. Rate, sum up and share them right here.`} />
      {error !== null && reviews === null ? (
        <ErrorState title="Your reviews could not be loaded" detail={error} action={<Button onClick={load}>Try again</Button>} />
      ) : reviews === null ? (
        <Loading label="Loading your reviews" className="grid gap-2">
          <Skeleton className="h-8 w-64" />
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </Loading>
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={PenLine}
          title="No reviews yet"
          description="Open a title and press Write a review, or start from your library."
          action={<Button onClick={() => navigate("/library")}>Go to your library</Button>}
        />
      ) : (
        <Database
          title="Your reviews"
          properties={PROPERTIES}
          rows={rows}
          views={views}
          onRowsChange={onRowsChange}
          onViewsChange={setViews}
          onOpenRow={(row) => {
            const review = reviews.find((r) => keyOf(r) === row.id);
            if (review) navigate(reviewPath(review.title.kind, review.title.externalId, review.season));
          }}
          canAdd={false}
        />
      )}
    </Page>
  );
}
