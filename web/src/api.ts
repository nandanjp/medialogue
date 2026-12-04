import type { SessionUser } from "../../src/auth/account.ts";

export type Account = SessionUser;

export class SignedOut extends Error {}

async function request<T>(method: string, path: string): Promise<T> {
  const res = await fetch(path, { method, headers: { accept: "application/json" } });
  if (res.status === 401) throw new SignedOut();
  if (!res.ok) throw new Error(`${method} ${path} failed: ${res.status}`);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  me: () => request<Account>("GET", "/api/auth/me"),
  signOut: () => request<void>("POST", "/api/auth/sign-out"),
  signOutEverywhere: () => request<void>("POST", "/api/auth/sign-out-everywhere"),
};

/** A full navigation, not fetch: the browser has to follow Google's redirects. */
export const signInUrl = (returnTo: string): string => `/api/auth/google/start?return=${encodeURIComponent(returnTo)}`;
