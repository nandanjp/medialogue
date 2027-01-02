import type { CSSProperties } from "react";
import { EyeOff, Globe } from "lucide-react";
import { RatingTag } from "@/components/rating.tsx";
import { Badge, Card, ProgressBar, type TagColor } from "@kujoforall/paper-ui";
import { cn } from "@kujoforall/paper-ui/lib/utils";

/* Beside the sign-in on a wide screen: a shelf of posters, fanned like cards in a
   hand, and in front a review written in the app, made of its real parts (a
   rating, a title's label, a verdict, the opening of the review and a spoiler,
   kept shut). The posters are drawn, with titles made up for the picture, so no
   one's artwork is borrowed. Scenery only: hidden from assistive technology and
   out of the tab order. */

type Drawn = { name: string; color: TagColor; motif: "sun" | "rain" | "door" | "wave" | "moon" };

const SHELF: Drawn[] = [
  { name: "The Long Ferry", color: "blue", motif: "wave" },
  { name: "Eleven Rooms", color: "purple", motif: "door" },
  { name: "Summer Static", color: "orange", motif: "sun" },
  { name: "Night Market", color: "pink", motif: "moon" },
  { name: "Glass Rain", color: "green", motif: "rain" },
];

function DrawnPoster({ poster, className, style }: { poster: Drawn; className?: string; style?: CSSProperties }) {
  const ink = `var(--tag-${poster.color}-ink)`;
  return (
    <div
      className={cn("relative aspect-[2/3] w-36 overflow-hidden rounded-surface shadow-popover", className)}
      style={{ background: `linear-gradient(165deg, var(--tag-${poster.color}-bg), color-mix(in oklab, ${ink} 55%, var(--surface)))`, ...style }}
    >
      <svg viewBox="0 0 90 135" className="absolute inset-0 size-full" aria-hidden>
        {poster.motif === "sun" && <circle cx="45" cy="52" r="22" fill={ink} opacity={0.55} />}
        {poster.motif === "moon" && <path d="M58 30a24 24 0 1 0 0 44a19 19 0 1 1 0-44z" fill={ink} opacity={0.55} />}
        {poster.motif === "door" && <rect x="30" y="26" width="30" height="52" rx="2" fill="none" stroke={ink} strokeWidth="2.5" opacity={0.6} />}
        {poster.motif === "wave" && <path d="M0 70q11-10 22 0t23 0t22 0t23 0v65H0z" fill={ink} opacity={0.45} />}
        {poster.motif === "rain" &&
          Array.from({ length: 9 }, (_, i) => <line key={i} x1={10 + i * 9} y1={18 + (i % 3) * 8} x2={4 + i * 9} y2={44 + (i % 3) * 8} stroke={ink} strokeWidth="1.6" opacity={0.5} />)}
      </svg>
      <p className="absolute inset-x-3 bottom-3 text-lead leading-tight font-bold text-balance" style={{ color: `color-mix(in oklab, ${ink} 30%, white)` }}>
        {poster.name}
      </p>
    </div>
  );
}

const rise = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms`, animationFillMode: "both" });

export function SignInScene() {
  return (
    <div aria-hidden inert className="relative flex h-full flex-col items-center justify-center px-10 py-12 select-none">
      {/* The shelf: five posters fanned out behind the review. */}
      <div className="relative h-64 w-full max-w-md">
        {SHELF.map((poster, i) => {
          const turn = (i - 2) * 9;
          return (
            <DrawnPoster
              key={poster.name}
              poster={poster}
              className="absolute top-0 left-1/2 animate-rise-in"
              // translate and rotate, not transform: the rise-in animation holds a transform of its own.
              style={{ ...rise(i * 90), translate: `calc(-50% + ${(i - 2) * 58}px) ${Math.abs(i - 2) * 10}px`, rotate: `${turn}deg`, zIndex: 5 - Math.abs(i - 2) }}
            />
          );
        })}
      </div>

      <Card className="relative z-10 -mt-4 w-full max-w-sm bg-surface p-4 shadow-popover animate-rise-in" style={rise(450)}>
        <div className="flex items-start gap-3">
          <DrawnPoster poster={SHELF[1]!} className="w-12 shrink-0 shadow-none [&_p]:hidden" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2">
              <span className="font-semibold">Eleven Rooms</span>
              <Badge color="blue" size="sm">
                K-drama
              </Badge>
            </p>
            <span className="mt-1 flex"><RatingTag rating={4.5} size="sm" /></span>
            <p className="mt-1.5 text-sm text-ink">A mystery about a building, and then quietly about the people in it.</p>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
          The first four episodes are a puzzle box. Then it stops caring about the puzzle, and so do you, because the neighbours have become people.
        </p>
        <p className="mt-2 flex items-center gap-1.5 rounded-control bg-surface-sunken px-2 py-1.5 text-caption text-ink-secondary">
          <EyeOff className="size-3.5" />
          Spoiler: who lives in room eleven
        </p>
        <div className="mt-3 flex items-center gap-3 border-t border-hairline pt-3 text-caption text-ink-tertiary">
          <span className="flex items-center gap-1">
            <Globe className="size-3.5 text-tag-green-ink" />
            Public
          </span>
          <ProgressBar size="sm" value={16} max={16} label="Episodes watched" className="w-12" />
          <span className="tabular-nums">16 of 16</span>
          <span className="ml-auto">by mina</span>
        </div>
      </Card>
    </div>
  );
}
