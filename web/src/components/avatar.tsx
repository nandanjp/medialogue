import { useState } from "react";
import { cn } from "@kujoforall/paper-ui/lib/utils";

/** Google's picture, or the first letter of the name when there is none or it fails. */
export function Avatar({ name, src, className }: { name: string; src: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  const base = cn("size-5 shrink-0 rounded-full", className);
  if (src === null || failed) {
    return (
      <span aria-hidden className={cn(base, "flex items-center justify-center bg-accent-tint text-caption font-semibold text-accent-text")}>
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  // No referrer: Google's image host refuses some requests that carry one.
  return <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={cn(base, "object-cover")} />;
}
