/** TMDB's terms ask every product using its API to say so (ADR-0006). */
export function TmdbCredit() {
  return (
    <p className="mt-16 text-caption text-ink-tertiary">
      Film and TV data from{" "}
      <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" className="underline decoration-ink-tertiary/50 underline-offset-2 hover:text-ink-secondary">
        TMDB
      </a>
      . This product uses the TMDB API but is not endorsed or certified by TMDB.
    </p>
  );
}
