import { Clapperboard } from "lucide-react";
import { tmdbImage } from "../../../src/catalog/shared.ts";
import { cn } from "@kujoforall/paper-ui/lib/utils";
import { Image } from "@kujoforall/paper-ui";

/** A title's poster at 2:3, the kit's picture, with a clapperboard when TMDB has none. */
export function Poster({ path, alt, size = "w342", className }: { path: string | null; alt: string; size?: "w185" | "w342" | "w500"; className?: string }) {
  return (
    <Image
      src={path === null ? null : tmdbImage(path, size)}
      alt={alt}
      aspect={2 / 3}
      loading="lazy"
      icon={<Clapperboard />}
      className={cn("rounded-surface shadow-[inset_0_0_0_1px_var(--hairline)]", className)}
    />
  );
}
