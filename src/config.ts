/**
 * Shutdown budget. `DRAIN_DELAY_MS + SHUTDOWN_TIMEOUT_MS` must stay under the
 * chart's terminationGracePeriodSeconds, or the kubelet kills the process
 * mid-request. test/shutdown-budget.test.ts asserts that against the chart.
 */
export const DRAIN_DELAY_MS = 5_000;
export const SHUTDOWN_TIMEOUT_MS = 20_000;

export const PORT = Number(process.env.PORT ?? 8080);

/** Replaced at bundle time by scripts/build-server.mjs, so the artifact is self-describing. */
export const BUILD_VERSION = process.env.BUILD_VERSION ?? "dev";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`${name} is required but was not set`);
  }
  return value;
}

/** Read at point of use, so code that needs no database boots without one. */
export const databaseUrl = (): string => requireEnv("DATABASE_URL");

/**
 * Where the browser reaches the app, e.g. `https://medialogue.nandan-hl.dev`.
 * Every absolute URL — the OAuth redirect, post-sign-in redirects — and the
 * Origin check come from this, because TLS ends at Cloudflare and request
 * headers cannot be trusted to say it. The default is the Vite dev server.
 */
export const publicOrigin = (): string => new URL(process.env.PUBLIC_ORIGIN ?? "http://localhost:5173").origin;

/** Over https the session cookie gets `Secure` and the `__Host-` prefix. */
export const isSecureOrigin = (): boolean => publicOrigin().startsWith("https:");

export const googleClientId = (): string => requireEnv("GOOGLE_CLIENT_ID");
export const googleClientSecret = (): string => requireEnv("GOOGLE_CLIENT_SECRET");

/** TMDB's v4 read access token; sent only server-side, never to the browser (ADR-0006). */
export const tmdbReadToken = (): string => requireEnv("TMDB_READ_TOKEN");

/**
 * Where uploaded image files are kept (ADR-0010). In the cluster this is the
 * mounted volume; unset, it is a directory beside the code, for dev and tests.
 */
export const imagesDir = (): string => process.env.IMAGES_DIR ?? "./.data/images";

/** Where the generated SQL lives in the image. */
export const migrationsDir = (): string => process.env.MIGRATIONS_DIR ?? "./drizzle";
