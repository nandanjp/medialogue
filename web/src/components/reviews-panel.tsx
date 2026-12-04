import { useEffect, useState } from "react";
import { ChevronDown, Globe, PenLine } from "lucide-react";
import { api } from "../api.ts";
import { Link, navigate, reviewPath } from "../routing.ts";
import type { TitleDetail } from "../../../src/catalog/shared.ts";
import type { ReviewSummary } from "../../../src/reviews/shared.ts";
import { Stars } from "@/components/stars.tsx";
import { Badge } from "@/ui/badge.tsx";
import { Button } from "@/ui/button.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/dropdown-menu.tsx";

/** Your reviews of this title, the whole and its seasons, and a way to start another. */
export function ReviewsPanel({ title }: { title: TitleDetail }) {
  const [reviews, setReviews] = useState<ReviewSummary[] | null>(null);

  useEffect(() => {
    api.reviewsOf(title.kind, title.externalId).then(setReviews, () => setReviews([]));
  }, [title.kind, title.externalId]);

  if (reviews === null) return null;

  const whole = reviews.find((r) => r.season === null);
  const seasonsLeft = title.seasons.filter((s) => s.number > 0 && !reviews.some((r) => r.season === s.number));
  const seasonName = (n: number) => title.seasons.find((s) => s.number === n)?.name ?? `Season ${n}`;

  return (
    <section className="mt-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-h3 text-ink">Your review</h2>
        <div className="flex gap-2">
          {whole === undefined && (
            <Button variant={reviews.length === 0 ? "primary" : "secondary"} onClick={() => navigate(reviewPath(title.kind, title.externalId))}>
              <PenLine />
              Write a review
            </Button>
          )}
          {seasonsLeft.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button>
                  Review a season
                  <ChevronDown className="opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
                {seasonsLeft.map((s) => (
                  <DropdownMenuItem key={s.number} onSelect={() => navigate(reviewPath(title.kind, title.externalId, s.number))}>
                    {s.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {reviews.length === 0 ? (
        <p className="mt-3 text-ink-secondary">You haven't written about this yet.</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {reviews.map((r) => (
            <li key={r.season ?? "whole"}>
              <Link
                href={reviewPath(title.kind, title.externalId, r.season)}
                className="block rounded-surface px-4 py-3 shadow-[inset_0_0_0_1px_var(--hairline)] transition-colors duration-100 hover:bg-tint-hover"
              >
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-secondary">
                  <span className="font-medium text-ink-secondary">{r.season === null ? "The whole thing" : seasonName(r.season)}</span>
                  {r.rating !== null && <Stars rating={r.rating} />}
                  {r.visibility === "public" && (
                    <Badge color="green" size="sm">
                      <Globe />
                      Public
                    </Badge>
                  )}
                </p>
                {r.verdict !== "" && <p className="mt-1.5 font-medium text-ink">{r.verdict}</p>}
                {r.excerpt !== "" && <p className="mt-1 line-clamp-2 text-sm text-ink-secondary">{r.excerpt}</p>}
                {r.verdict === "" && r.excerpt === "" && <p className="mt-1 text-sm text-ink-tertiary">Nothing written yet</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
