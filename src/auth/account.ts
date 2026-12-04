/** The signed-in person as the API returns it. Shared with the SPA, so it imports nothing. */
export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  /** Null until chosen; needed before anything is published. */
  handle: string | null;
  publicName: string | null;
};
