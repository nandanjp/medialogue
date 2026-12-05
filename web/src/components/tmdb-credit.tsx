import { TextLink } from "@kujoforall/paper-ui";

/** TMDB's required credit, at the foot of every page with its data. */
export function TmdbCredit() {
  return (
    <p className="mt-16 text-caption text-ink-tertiary">
      Film and TV data from <TextLink href="https://www.themoviedb.org" external>TMDB</TextLink>. This product uses the TMDB API but is not endorsed or certified by TMDB.
    </p>
  );
}
