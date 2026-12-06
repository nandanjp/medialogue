import { useCallback, useEffect, useState } from "react";
import { api } from "../api.ts";
import { LIBRARY_CHANGED } from "./library-events.ts";
import { useToast } from "@kujoforall/paper-ui";
import type { CatalogKind } from "../../../src/catalog/shared.ts";
import { errorMessage } from "@/lib/format.ts";

const keyOf = (kind: CatalogKind, id: number) => `${kind}:${id}`;

/**
 * Which titles are already in the library, so discovery can mark them rather
 * than offer them again, and a quick add that updates the marks at once.
 */
export function useLibraryKeys() {
  const toast = useToast();
  const [keys, setKeys] = useState<Set<string>>(new Set());
  useEffect(() => {
    const load = () => void api.library().then((entries) => setKeys(new Set(entries.map((e) => keyOf(e.title.kind, e.title.externalId)))), () => {});
    load();
    // Added, removed or moved anywhere else: the ticks follow.
    window.addEventListener(LIBRARY_CHANGED, load);
    return () => window.removeEventListener(LIBRARY_CHANGED, load);
  }, []);
  const has = useCallback((kind: CatalogKind, id: number) => keys.has(keyOf(kind, id)), [keys]);
  /** Adds a title to Plan to watch; a failure is said, not thrown. */
  const add = useCallback(
    async (kind: CatalogKind, id: number) => {
      try {
        await api.setEntry(kind, id, "planned");
        setKeys((prev) => new Set(prev).add(keyOf(kind, id)));
      } catch (e) {
        toast({ tone: "error", message: `Not added: ${errorMessage(e)}` });
      }
    },
    [toast],
  );
  return { has, add };
}

