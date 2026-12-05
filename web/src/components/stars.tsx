import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { Star } from "lucide-react";
import { cn } from "@kujoforall/paper-ui/lib/utils";

/** One star, filled whole, half or not at all. */
function Glyph({ fill, className }: { fill: 0 | 0.5 | 1; className?: string }) {
  return (
    <span className={cn("relative inline-block", className)}>
      <Star className="size-full text-ink-tertiary/50" strokeWidth={1.5} />
      {fill > 0 && (
        <span className="absolute inset-0 overflow-hidden" style={{ width: fill === 1 ? "100%" : "50%" }}>
          <Star className="size-full fill-tag-yellow-ink text-tag-yellow-ink" strokeWidth={1.5} style={{ width: "var(--star)", height: "var(--star)" }} />
        </span>
      )}
    </span>
  );
}

const fillOf = (rating: number, i: number): 0 | 0.5 | 1 => (rating >= i + 1 ? 1 : rating >= i + 0.5 ? 0.5 : 0);

/** A rating, read-only. */
export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className={cn("inline-flex [--star:0.875rem]", className)}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Glyph key={i} fill={fillOf(rating, i)} className="size-(--star)" />
      ))}
    </span>
  );
}

/**
 * Half stars from 0.5 to 5: the left half of a star is a half. Arrow keys move
 * by halves; pressing the current rating again clears it.
 */
export function StarInput({ value, onChange, disabled }: { value: number | null; onChange: (rating: number | null) => void; disabled?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;

  const at = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return i + (e.clientX - rect.left < rect.width / 2 ? 0.5 : 1);
  };
  const choose = (rating: number) => onChange(rating === value ? null : rating);
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowUp" ? 0.5 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -0.5 : 0;
    if (step === 0) return;
    e.preventDefault();
    const next = Math.min(5, Math.max(0, (value ?? 0) + step));
    onChange(next === 0 ? null : next);
  };

  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Rating"
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={value ?? 0}
      aria-valuetext={value === null ? "Not rated" : `${value} out of 5 stars`}
      onKeyDown={onKey}
      onPointerLeave={() => setHover(null)}
      className="inline-flex items-center rounded-control outline-offset-2 [--star:1.5rem] focus-visible:outline-2 focus-visible:outline-accent"
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <button
          key={i}
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-hidden
          onPointerMove={(e) => setHover(at(e, i))}
          onClick={(e) => choose(at(e as unknown as PointerEvent<HTMLButtonElement>, i))}
          className="p-0.5 transition-transform duration-100 hover:scale-110 active:scale-95"
        >
          <Glyph fill={fillOf(shown, i)} className="size-(--star)" />
        </button>
      ))}
      <span className="tabular-nums ml-2 w-16 text-sm text-ink-secondary">{shown === 0 ? "Not rated" : `${shown} / 5`}</span>
    </div>
  );
}
