import { useCallback, useSyncExternalStore } from "react";
import { api } from "../api.ts";
import { LIBRARY_CHANGED } from "./library-events.ts";
import { useToast } from "@kujoforall/paper-ui";
import type { CatalogKind } from "../../../src/catalog/shared.ts";
import type { Status } from "../../../src/library/shared.ts";
import { errorMessage } from "@/lib/format.ts";

const keyOf = (kind: CatalogKind, id: number) => `${kind}:${id}`;

/* What is in the library and with what status, kept once for the whole page: a
   screen of a dozen lists asks for it once, not a dozen times. Loaded when first
   wanted, and again whenever the library changes anywhere (LIBRARY_CHANGED). */
let statuses = new Map<string, Status>();
let started = false;
const listeners = new Set<() => void>();

function load(): void {
  void api.library().then(
    (entries) => {
      statuses = new Map(entries.map((e) => [keyOf(e.title.kind, e.title.externalId), e.status]));
      for (const l of listeners) l();
    },
    () => {},
  );
}

function subscribe(listener: () => void): () => void {
  if (!started) {
    started = true;
    load();
    window.addEventListener(LIBRARY_CHANGED, load);
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Marks a title as in the library at once, before the next load says so. */
function mark(key: string, status: Status): void {
  statuses = new Map(statuses).set(key, status);
  for (const l of listeners) l();
}

/**
 * Which titles are already in the library and how far along, so discovery can mark
 * them (a tick, or their status) rather than offer them again, and a quick add that
 * updates the marks at once.
 */
export function useLibraryKeys() {
  const toast = useToast();
  const map = useSyncExternalStore(subscribe, () => statuses);
  const has = useCallback((kind: CatalogKind, id: number) => map.has(keyOf(kind, id)), [map]);
  const status = useCallback((kind: CatalogKind, id: number) => map.get(keyOf(kind, id)) ?? null, [map]);
  /** Adds a title to Plan to watch; a failure is said, not thrown. */
  const add = useCallback(
    async (kind: CatalogKind, id: number) => {
      try {
        await api.setEntry(kind, id, "planned");
        mark(keyOf(kind, id), "planned");
      } catch (e) {
        toast({ tone: "error", message: `Not added: ${errorMessage(e)}` });
      }
    },
    [toast],
  );
  return { has, status, add };
}
