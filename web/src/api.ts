import type { SessionUser } from "../../src/auth/account.ts";
import type { CatalogKind, SearchPage, TitleDetail } from "../../src/catalog/shared.ts";

export type Account = SessionUser;

export class SignedOut extends Error {}
export class NotFound extends Error {}

/** The server's own wording when it has some; it is written for people. */
async function request<T>(method: string, path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { method, headers: { accept: "application/json" }, signal });
  if (res.status === 401) throw new SignedOut();
  if (res.status === 404) throw new NotFound();
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Something went wrong (${res.status}).`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  me: () => request<Account>("GET", "/api/auth/me"),
  signOut: () => request<void>("POST", "/api/auth/sign-out"),
  signOutEverywhere: () => request<void>("POST", "/api/auth/sign-out-everywhere"),
  search: (query: string, page: number, signal?: AbortSignal) =>
    request<SearchPage>("GET", `/api/catalog/search?q=${encodeURIComponent(query)}&page=${page}`, signal),
  title: (kind: CatalogKind, id: number) => request<TitleDetail>("GET", `/api/catalog/${kind}/${id}`),
};

/** A full navigation, not fetch: the browser has to follow Google's redirects. */
export const signInUrl = (returnTo: string): string => `/api/auth/google/start?return=${encodeURIComponent(returnTo)}`;
