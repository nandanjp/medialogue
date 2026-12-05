import { Clapperboard } from "lucide-react";
import { tmdbImage } from "../../../src/catalog/shared.ts";
import { cn } from "@kujoforall/paper-ui/lib/utils";
import { Image } from "@kujoforall/paper-ui";

/** A title's poster at 2:3, or a quiet stand-in when TMDB has none. */
export function Poster({ path, alt, size = "w342", className }: { path: string | null; alt: string; size?: "w185" | "w342" | "w500"; className?: string }) {
  if (path === null) {
    return (
      <span className={cn("flex aspect-[2/3] items-center justify-center rounded-surface bg-surface-sunken text-ink-tertiary shadow-[inset_0_0_0_1px_var(--hairline)]", className)}>
        <Clapperboard className="size-6" />
      </span>
    );
  }
  return <Image src={tmdbImage(path, size)} alt={alt} aspect={2 / 3} loading="lazy" className={cn("rounded-surface shadow-[inset_0_0_0_1px_var(--hairline)]", className)} />;
}
