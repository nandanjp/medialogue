import { useEffect } from "react";
import { ChevronDown, Globe, PenLine } from "lucide-react";
import { api } from "../api.ts";
import { Link, navigate, reviewPath } from "../routing.ts";
import type { TitleDetail } from "../../../src/catalog/shared.ts";
import {
  Badge,
  Button,
  Card,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorState,
  Section,
} from "@kujoforall/paper-ui";
import { RatingTag } from "@/components/rating.tsx";
import { LIBRARY_CHANGED } from "@/lib/library-events.ts";
import { errorMessage } from "@/lib/format.ts";
import { useResource } from "@kujoforall/paper-ui/hooks/use-resource";

/** Your reviews of this title, the whole and its seasons, and a way to start another. */
export function ReviewsPanel({ title }: { title: TitleDetail }) {
  const { data: reviews, error: failed, reload: load } = useResource((signal) => api.reviewsOf(title.kind, title.externalId, signal), [title.kind, title.externalId]);
  // A rating or note given on completing the title shows here at once.
  useEffect(() => {
    window.addEventListener(LIBRARY_CHANGED, load);
    return () => window.removeEventListener(LIBRARY_CHANGED, load);
  }, [load]);
  if (failed !== null)
    return (
      <Section title="Your review">
        <ErrorState compact title="Your reviews of this couldn't be loaded" detail={errorMessage(failed)} action={<Button size="sm" onClick={load}>Try again</Button>} />
      </Section>
    );
  if (reviews === undefined) return null;

  const whole = reviews.find((r) => r.season === null);
  const seasonsLeft = title.seasons.filter((s) => s.number > 0 && !reviews.some((r) => r.season === s.number));
  const seasonName = (n: number) => title.seasons.find((s) => s.number === n)?.name ?? `Season ${n}`;

  return (
    <Section
      title="Your review"
      aside={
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
      }
    >
      {reviews.length === 0 ? (
        <p className="text-ink-secondary">You haven't written about this yet.</p>
      ) : (
        <ul className="mt-2 grid gap-3">
          {reviews.map((r) => (
            <li key={r.season ?? "whole"}>
              <Card interactive asChild className="block px-4 py-3">
                <Link href={reviewPath(title.kind, title.externalId, r.season)}>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-secondary">
                  <span className="font-medium text-ink-secondary">{r.season === null ? "The whole thing" : seasonName(r.season)}</span>
                  {r.rating !== null && <RatingTag rating={r.rating} size="sm" />}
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
              </Card>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
