import { useEffect, useRef, useState } from "react";
import { Badge, Slider } from "@kujoforall/paper-ui";
import { MAX_RATING } from "../../../src/reviews/shared.ts";
import { ratingColor, ratingText } from "@/lib/library-facts.ts";

/** Long enough for a drag, or a few presses of an arrow, to be one change. */
const SAVE_AFTER_MS = 600;

/**
 * A rating given on a slider, out of ten in halves, with the score large in a box that
 * takes its colour (ADR-0021). All the way left is unrated, as Clear makes it. With
 * `settle`, for a place that saves each change by itself, `onChange` hears only where
 * the slider came to rest, a moment after the last move or on leaving.
 */
export function RatingSlider({ value, onChange, disabled, settle = false }: { value: number | null; onChange: (rating: number | null) => void; disabled?: boolean; settle?: boolean }) {
  const [shown, setShown] = useState(value);
  const pending = useRef<{ next: number | null; timer: ReturnType<typeof setTimeout> } | null>(null);
  // The timer reads these, not the render it was set in.
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  // Follows the owner (a rating put back after a failed save), but not mid-drag.
  const [given, setGiven] = useState(value);
  if (value !== given) {
    setGiven(value);
    if (pending.current === null) setShown(value);
  }
  const flush = () => {
    const waiting = pending.current;
    if (waiting === null) return;
    clearTimeout(waiting.timer);
    pending.current = null;
    if (waiting.next !== latest.current.value) latest.current.onChange(waiting.next);
  };
  useEffect(() => flush, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (next: number | null) => {
    setShown(next);
    if (!settle) return onChange(next);
    if (pending.current !== null) clearTimeout(pending.current.timer);
    pending.current = { next, timer: setTimeout(flush, SAVE_AFTER_MS) };
  };

  const color = shown === null ? "gray" : ratingColor(shown);
  return (
    <span className="flex w-full max-w-72 items-center gap-3">
      <span
        aria-hidden
        className="grid h-11 w-13 shrink-0 place-items-center rounded-control text-xl font-semibold tabular-nums transition-colors duration-(--duration-fast)"
        style={{ backgroundColor: `var(--tag-${color}-bg)`, color: `var(--tag-${color}-ink)` }}
      >
        {shown === null ? "–" : ratingText(shown)}
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <Slider
          aria-label="Your rating"
          min={0}
          max={MAX_RATING}
          step={0.5}
          value={shown ?? 0}
          valueText={shown === null ? "Not rated" : `${shown} out of ${MAX_RATING}`}
          disabled={disabled}
          onChange={(n) => change(n === 0 ? null : n)}
        />
        <span className="flex items-center justify-between gap-2 text-caption text-ink-tertiary">
          {shown === null ? "Slide to rate" : `out of ${MAX_RATING}`}
          {shown !== null && (
            <button type="button" disabled={disabled} onClick={() => change(null)} className="rounded-small text-ink-secondary hover:text-ink hover:underline disabled:pointer-events-none" aria-label="Clear your rating">
              Clear
            </button>
          )}
        </span>
      </span>
    </span>
  );
}

/** A rating where it is only shown: the library table's tag, red to green. */
export function RatingTag({ rating, size }: { rating: number; size?: "sm" | "md" }) {
  return (
    <Badge color={ratingColor(rating)} size={size} aria-label={`${rating} out of ${MAX_RATING}`}>
      ★ {ratingText(rating)}
    </Badge>
  );
}
