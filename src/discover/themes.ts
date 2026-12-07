import { searchKeywords } from "../catalog/tmdb.ts";
import { THEMES, type ThemeKey } from "./shared.ts";

/** Keyword ids hardly change; each process looks a theme up once a week. Losing this on a restart costs a call per keyword. */
const WEEK_MS = 7 * 86_400_000;
const cache = new Map<ThemeKey, { at: number; ids: number[] }>();

/**
 * The TMDB keyword ids a theme stands for: for each of its keywords, the one whose
 * name is it exactly (ignoring case). Empty when TMDB has none of them, in which
 * case the theme narrows nothing rather than everything.
 */
export async function themeKeywords(key: ThemeKey): Promise<number[]> {
  const hit = cache.get(key);
  if (hit !== undefined && Date.now() - hit.at < WEEK_MS) return hit.ids;
  const theme = THEMES.find((t) => t.key === key)!;
  const found = await Promise.all(
    theme.keywords.map(async (name) => (await searchKeywords(name)).find((k) => k.name.toLowerCase() === name.toLowerCase())?.id ?? null),
  );
  const ids = [...new Set(found.filter((id): id is number => id !== null))];
  if (ids.length === 0) console.error(`theme ${key}: TMDB has none of the keywords ${theme.keywords.join(", ")}`);
  cache.set(key, { at: Date.now(), ids });
  return ids;
}

/** Forgets every looked-up theme (tests). */
export const forgetThemes = (): void => cache.clear();
