import { useMemo } from "react";
import { PenLine } from "lucide-react";
import { api } from "./api.ts";
import { navigate, reviewPath, useCrumbs } from "./routing.ts";
import { MAX_RATING, MAX_VERDICT, type ReviewSummary, type Visibility } from "../../src/reviews/shared.ts";
import { labelFor, tmdbImage } from "../../src/catalog/shared.ts";
import { RATING_PROPERTY } from "@/lib/library-facts.ts";
import { coverSrc } from "@/components/cover-picker.tsx";
import { LABEL_COLOURS } from "@/components/title-label.tsx";
import { useSavedViews } from "@/lib/saved-views.ts";
import { Button, Database, EmptyState, IconTile, Page, PageHeader, Section, useToast } from "@kujoforall/paper-ui";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";
import { ReviewNudge } from "@/components/review-nudge.tsx";
import { newView, type Property, type Row, type Value, type View } from "@kujoforall/paper-ui/lib/database";
import { errorMessage, formatCount } from "@/lib/format.ts";
import { Failed } from "@/components/states.tsx";

/* Your reviews as the kit's database: a table, covers and a list, each with its
   own filter and sort, kept in this browser. The title and dates are the
   server's; the rating, the verdict and who can read it are edited in place and
   saved as they change. A row opens the review. */

const LABELS = Object.keys(LABEL_COLOURS).concat("Series");

const PROPERTIES: Property[] = [
  { id: "title", name: "Review", type: "title", readOnly: true },
  RATING_PROPERTY,
  { id: "verdict", name: "Verdict", type: "text" },
  { id: "visibility", name: "Who can read it", type: "select", options: [
    { id: "private", name: "Only you", color: "gray" },
    { id: "public", name: "Public", color: "green" },
  ] },
  { id: "kind", name: "Kind", type: "select", readOnly: true, options: LABELS.map((l) => ({ id: l, name: l, color: LABEL_COLOURS[l] ?? "gray" })) },
  { id: "written", name: "Written", type: "date", readOnly: true },
  { id: "updated", name: "Updated", type: "date", readOnly: true },
];

/** Finished titles suggested for a review under the list. */
const NEXT = 6;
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
  {
    ...newView("table", PROPERTIES, "table", "All"),
    sort: [{ property: "updated", direction: "desc" }],
    hidden: ["written"],
    // The verdict is the line worth reading; a rating is a tag.
    widths: { title: 260, rating: 90, verdict: 380, visibility: 140, kind: 120, updated: 130 },
  },
  { ...newView("gallery", PROPERTIES, "covers", "Covers"), hidden: ["written", "updated", "kind", "visibility"] },
  { ...newView("list", PROPERTIES, "list", "List"), hidden: ["written", "kind"] },
];

/** A rating as the server keeps it: 0.5 to 10 in halves, or none. Anything else is put back. */
function ratingOf(value: Value): number | null | undefined {
  if (value === null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0.5 || n > MAX_RATING) return undefined;
  return Math.round(n * 2) / 2;
}

export function Reviews() {
  useCrumbs([{ label: "Reviews" }]);
  const toast = useToast();
  const { data: reviews, error, reload, setData: setReviews } = useResource((signal) => api.reviews(signal), []);
  const { data: library } = useResource((signal) => api.library(undefined, signal), []);
  // Finished but not written about (as a whole), the latest first.
  const unreviewed = useMemo(() => {
    const written = new Set((reviews ?? []).filter((r) => r.season === null).map((r) => `${r.title.kind}:${r.title.externalId}`));
    return (library ?? []).filter((e) => e.status === "completed" && !written.has(`${e.title.kind}:${e.title.externalId}`)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [reviews, library]);
  const [views, setViews] = useSavedViews("medialogue-review-views", DEFAULT_VIEWS);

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
          toast({ tone: "error", message: `A rating is from 0.5 to ${MAX_RATING}, in halves.` });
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
          toast({ tone: "error", message: `${review.title.name} could not be saved: ${errorMessage(e)}` });
        },
      );
    }
  };

  if (error !== null && reviews === undefined) return <Failed title="Your reviews could not be loaded" error={error} retry={reload} />;
  return (
    <Page>
      <PageHeader title="Reviews" lead={reviews === undefined ? undefined : `${formatCount(reviews.length, "review")}. Rate, sum up and share them right here.`} />
      {reviews !== undefined && reviews.length === 0 ? (
        <EmptyState
          icon={PenLine}
          title="No reviews yet"
          description="Open a title and press Write a review, or start from your library."
          action={<Button onClick={() => navigate("/library")}>Go to your library</Button>}
        />
      ) : (
        <Database
          loading={reviews === undefined}
          properties={PROPERTIES}
          rows={rows}
          views={views}
          onRowsChange={onRowsChange}
          onViewsChange={setViews}
          onOpenRow={(row) => {
            const review = reviews?.find((r) => keyOf(r) === row.id);
            if (review) navigate(reviewPath(review.title.kind, review.title.externalId, review.season));
          }}
          canAdd={false}
        />
      )}
      {/* What to write about next, so a short list of reviews is not a page of nothing. */}
      {unreviewed.length > 0 && (
        <Section className="mt-14" title="Write about these next" description="Finished, and not reviewed yet" icon={<IconTile icon={PenLine} color="purple" />}>
          <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]">
            {unreviewed.slice(0, NEXT).map((e, i) => (
              <li key={`${e.title.kind}:${e.title.externalId}`} className="animate-rise-in [animation-fill-mode:both]" style={{ animationDelay: `${i * 40}ms` }}>
                <ReviewNudge entry={e} />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}
