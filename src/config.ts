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

/** Where the generated SQL lives in the image. */
export const migrationsDir = (): string => process.env.MIGRATIONS_DIR ?? "./drizzle";
