import { formatShortDay, toISODate } from "@kujoforall/paper-ui/lib/dates";

export { errorMessage } from "@kujoforall/paper-ui/lib/errors";
export { formatCount } from "@kujoforall/paper-ui/lib/number";

/** A moment the server kept, as the day it was in the reader's time zone: "3 Dec 2026". */
export const day = (iso: string): string => formatShortDay(new Date(iso));

/** A moment the server kept, as the reader's local `YYYY-MM-DD` (not the UTC day an ISO string starts with). */
export const localDay = (iso: string): string => toISODate(new Date(iso));

/** A release date's year, "2019", or null without one. */
export const yearOf = (date: string | null): string | null => date?.slice(0, 4) ?? null;
