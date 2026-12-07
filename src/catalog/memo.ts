/**
 * What TMDB answered, kept in this process for a while: a title's cast or a
 * person's work changes rarely, and a page opened twice should not ask twice.
 * Bounded, oldest out first; a failure is not kept.
 */
export function memo<T>(ttlMs: number, max = 500) {
  const kept = new Map<string, { at: number; value: Promise<T> }>();
  const get = (key: string, load: () => Promise<T>): Promise<T> => {
    const hit = kept.get(key);
    if (hit !== undefined && Date.now() - hit.at < ttlMs) return hit.value;
    const value = load();
    kept.delete(key);
    kept.set(key, { at: Date.now(), value });
    if (kept.size > max) kept.delete(kept.keys().next().value!);
    value.catch(() => kept.delete(key));
    return value;
  };
  return Object.assign(get, { clear: () => kept.clear() });
}
