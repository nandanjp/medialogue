import { useEffect, useRef, useState } from "react";
import { Badge, NumberInput } from "@kujoforall/paper-ui";
import { RATINGS } from "@/lib/library-facts.ts";

/** Long enough to step from unrated to 4 as one change. */
const SAVE_AFTER_MS = 600;

/**
 * A rating given with − and +, a half at a time (ADR-0019): 0 is unrated, 5 the most.
 * A typed number goes to the nearest half. With `settle`, for a place that saves each
 * change by itself, `onChange` hears only where the stepping came to rest, a moment
 * after the last press or on leaving.
 */
export function RatingStepper({ value, onChange, disabled, settle = false }: { value: number | null; onChange: (rating: number | null) => void; disabled?: boolean; settle?: boolean }) {
  const [shown, setShown] = useState(value);
  const pending = useRef<{ next: number | null; timer: ReturnType<typeof setTimeout> } | null>(null);
  // The timer reads these, not the render it was set in.
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  // Follows the owner (a rating put back after a failed save), but not mid-stepping.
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

  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <NumberInput
        aria-label="Your rating, out of 5"
        size="sm"
        steppers
        step={0.5}
        min={0}
        max={5}
        disabled={disabled}
        value={shown ?? 0}
        // As wide as the episode stepper, whose − and + the kit makes larger on a touch screen.
        className="w-28 [@media(pointer:coarse)]:w-[8.5rem]"
        onChange={(n) => {
          const halves = Math.round((n ?? 0) * 2) / 2;
          const next = halves === 0 ? null : halves;
          if (next !== shown) change(next);
        }}
      />
      <span className="text-sm whitespace-nowrap text-ink-tertiary">{shown === null ? "Not rated" : "out of 5"}</span>
    </span>
  );
}

/** A rating where it is only shown: the library table's tag, red to green. */
export function RatingTag({ rating, size }: { rating: number; size?: "sm" | "md" }) {
  const tag = RATINGS.find((r) => r.id === String(Math.round(rating * 2) / 2));
  return (
    <Badge color={tag?.color} size={size} aria-label={`${rating} out of 5`}>
      ★ {rating}
    </Badge>
  );
}
