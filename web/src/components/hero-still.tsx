import { tmdbImage } from "../../../src/catalog/shared.ts";
import { Image } from "@kujoforall/paper-ui";

/**
 * A hero's still, behind its words. TMDB's stills are 16:9 with the subject anywhere
 * and no focal point to crop to, so a narrow hero (a phone's, taller than wide) shows
 * the whole still across its top, fading into the dark below, rather than a middle
 * third of it cut to fill the height. From a tablet the hero is about as wide as the
 * still, so it fills it, losing only a little at the top and bottom.
 */
export function HeroStill({ path }: { path: string | null }) {
  if (path === null) return null;
  return (
    <Image
      src={tmdbImage(path, "w1280")}
      alt=""
      className="absolute inset-x-0 top-0 aspect-video w-full rounded-none [mask-image:linear-gradient(to_bottom,black_60%,transparent)] @3xl:inset-0 @3xl:aspect-auto @3xl:h-full @3xl:[mask-image:none] [&_img]:h-full [&_img]:object-cover"
    />
  );
}
