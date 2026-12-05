import { useEffect, useState } from "react";
import type { View } from "@kujoforall/paper-ui/lib/database";

/** A database's views as the reader arranged them, kept in this browser; the defaults until then, or if storage is refused. */
export function useSavedViews(key: string, defaults: () => View[]): [View[], (views: View[]) => void] {
  const [views, setViews] = useState<View[]>(() => {
    try {
      const stored = localStorage.getItem(key);
      const parsed = stored === null ? null : (JSON.parse(stored) as View[]);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaults();
    } catch {
      return defaults();
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(views));
    } catch {
      // Private mode: the arrangement lasts for this visit only.
    }
  }, [key, views]);
  return [views, setViews];
}
