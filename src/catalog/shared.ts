/**
 * What the catalogue API returns. Shared with the SPA, so it imports nothing.
 */
export type CatalogKind = "tv" | "movie";

export type SearchResult = {
  kind: CatalogKind;
  externalId: number;
  name: string;
  originalName: string;
  year: number | null;
  posterPath: string | null;
  originCountries: string[];
  originalLanguage: string;
  animation: boolean;
  /** When it first aired or was released, `YYYY-MM-DD`: a catalogue says "Mar 2026", and "Coming" before it. */
  firstAired: string | null;
  /** TMDB's average out of 10, and how many votes make it: a score from a handful of votes means little. */
  score: number | null;
  votes: number;
  /** TMDB's genre ids; the genre lists name them (GET /api/discover/genres). */
  genreIds: number[];
  overview: string;
  backdropPath: string | null;
};

/** A person a search found: an actor or director, by their photo and what they are known for. */
export type PersonResult = { id: number; name: string; profilePath: string | null; department: string; knownFor: string[] };

/** `people` only from a search by name, and only on its first page. */
export type SearchPage = { results: SearchResult[]; page: number; totalPages: number; people?: PersonResult[] };

export type Season = { number: number; name: string; episodeCount: number; airDate: string | null; posterPath: string | null };

/** Someone in a title's cast, by the part they played (and in a series, in how many episodes). */
export type CastMember = { id: number; name: string; character: string; profilePath: string | null; episodes: number | null };
/** Who made a title: its directors and writers (or a series' creators). */
export type Maker = { id: number; name: string; job: string };
/** What a title's page shows beyond its own facts, fetched apart so the cached title stays lean. */
export type TitleExtras = { cast: CastMember[]; makers: Maker[]; similar: SearchResult[] };

export type Episode = { number: number; name: string; overview: string; airDate: string | null; runtimeMinutes: number | null; stillPath: string | null; score: number | null };
/** `cast` is this season's own: a show can change its whole cast between seasons. */
export type SeasonDetail = { number: number; name: string; overview: string; airDate: string | null; posterPath: string | null; episodes: Episode[]; cast: CastMember[] };

/** A person's page: who they are, and the titles they acted in or made, most known first. */
export type PersonDetail = {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  placeOfBirth: string | null;
  profilePath: string | null;
  department: string;
  /** Their parts: each title once, with the character (or job) beside it. */
  credits: (SearchResult & { role: string })[];
};

export type TitleDetail = {
  kind: CatalogKind;
  externalId: number;
  name: string;
  originalName: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releasedOn: string | null;
  status: string | null;
  airing: boolean;
  genres: string[];
  originCountries: string[];
  originalLanguage: string;
  animation: boolean;
  runtimeMinutes: number | null;
  seasonCount: number | null;
  episodeCount: number | null;
  /** Specials (season 0) last: they are extras, not the next thing to watch. */
  seasons: Season[];
};

const DRAMA_BY_COUNTRY: Record<string, string> = { KR: "K-drama", CN: "C-drama", TW: "Taiwanese drama", JP: "J-drama", TH: "Thai drama" };

/**
 * What to call a title. TMDB knows film or TV only (ADR-0006); "anime" and
 * "K-drama" are read off language, country and genre, which is imperfect: a
 * Japanese animated film made for children is "Anime" here too.
 */
export function labelFor(t: Pick<SearchResult, "kind" | "originCountries" | "originalLanguage" | "animation">): string {
  if (t.animation && t.originalLanguage === "ja") return "Anime";
  if (t.kind === "movie") return t.animation ? "Animated film" : "Film";
  if (t.animation) return "Animated series";
  for (const country of t.originCountries) {
    const drama = DRAMA_BY_COUNTRY[country];
    if (drama !== undefined) return drama;
  }
  return "Series";
}

/** TMDB serves its own images; the size is chosen per use (ADR-0006). */
export const tmdbImage = (path: string, size: "w185" | "w300" | "w342" | "w500" | "w780" | "w1280"): string =>
  `https://image.tmdb.org/t/p/${size}${path}`;
