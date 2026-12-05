import { useCallback, useEffect, useState } from "react";
import { api } from "../api.ts";
import type { CatalogKind } from "../../../src/catalog/shared.ts";

const keyOf = (kind: CatalogKind, id: number) => `${kind}:${id}`;

/**
 * Which titles are already in the library, so discovery can mark them rather
 * than offer them again, and a quick add that updates the marks at once.
 */
export function useLibraryKeys() {
  const [keys, setKeys] = useState<Set<string>>(new Set());
  useEffect(() => {
    api.library().then((entries) => setKeys(new Set(entries.map((e) => keyOf(e.title.kind, e.title.externalId)))), () => {});
  }, []);
  const has = useCallback((kind: CatalogKind, id: number) => keys.has(keyOf(kind, id)), [keys]);
  const add = useCallback(async (kind: CatalogKind, id: number) => {
    await api.setEntry(kind, id, "planned");
    setKeys((prev) => new Set(prev).add(keyOf(kind, id)));
  }, []);
  return { has, add };
}

