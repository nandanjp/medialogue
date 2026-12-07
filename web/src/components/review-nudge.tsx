import { Star } from "lucide-react";
import { Link, navigate, reviewPath, titlePath } from "../routing.ts";
import { tmdbImage } from "../../../src/catalog/shared.ts";
import type { LibraryEntry } from "../../../src/library/shared.ts";
import { TitleLabel } from "@/components/title-label.tsx";
import { Button } from "@kujoforall/paper-ui";

/** A finished title asking to be reviewed: its poster, when it was finished, five stars to start with, and Review. */
export function ReviewNudge({ entry: e }: { entry: LibraryEntry }) {
  const go = () => navigate(reviewPath(e.title.kind, e.title.externalId));
  return (
    <div className="flex h-full items-center gap-4 rounded-surface bg-surface-sunken p-3 shadow-edge">
      <Link href={titlePath(e.title.kind, e.title.externalId)} className="aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-small bg-tint-hover">
        {e.title.posterPath !== null && <img src={tmdbImage(e.title.posterPath, "w185")} alt="" className="size-full object-cover" />}
      </Link>
      <div className="grid min-w-0 flex-1 gap-1">
        <Link href={titlePath(e.title.kind, e.title.externalId)} className="truncate font-medium text-ink hover:underline">
          {e.title.name}
        </Link>
        <p className="flex flex-wrap items-center gap-2 text-caption text-ink-tertiary">
          <TitleLabel title={e.title} size="sm" />
          {e.finishedAt !== null && <span>Finished {new Date(e.finishedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>}
        </p>
        {/* Stars to start with: any of them opens the review, to rate it there. */}
        <div className="flex gap-0.5 pt-0.5" role="group" aria-label={`Rate ${e.title.name}`}>
          {Array.from({ length: 5 }, (_, i) => (
            <button key={i} type="button" onClick={go} aria-label={`${i + 1} of 5`} className="peer text-ink-disabled transition-colors hover:text-tag-yellow-ink [&:has(~button:hover)]:text-tag-yellow-ink">
              <Star className="size-4 fill-current" />
            </button>
          ))}
        </div>
      </div>
      <Button size="sm" variant="secondary" onClick={go} aria-label={`Review ${e.title.name}`}>
        Review
      </Button>
    </div>
  );
}
