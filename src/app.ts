import { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";
import { authRoutes } from "./auth/routes.ts";
import { catalogRoutes } from "./catalog/routes.ts";
import { libraryRoutes } from "./library/routes.ts";
import { imageRoutes } from "./images/routes.ts";
import { reviewRoutes } from "./reviews/routes.ts";
import { BUILD_VERSION } from "./config.ts";
import { headers, requireSession, sameOrigin, type AppEnv } from "./http/security.ts";
import { isReady } from "./readiness.ts";

export type AppOptions = {
  /** Where the built SPA lives, relative to cwd. Omitted in tests and dev. */
  staticRoot?: string;
};

export function createApp(options: AppOptions = {}): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.get("/health", (c) => c.json({ status: "ok", version: BUILD_VERSION }));

  // Answers 200 even while draining. A draining pod is alive, and restarting
  // it would drop the in-flight requests shutdown is waiting on.
  app.get("/health/live", (c) => c.json({ status: "ok" }));

  // Reflects only this process, never an upstream: at one replica, failing
  // readiness during someone else's outage would take the whole site down.
  app.get("/health/ready", (c) =>
    isReady() ? c.json({ status: "ready" }) : c.json({ status: "draining" }, 503),
  );

  app.use("*", headers());
  app.use("/api/*", sameOrigin(), requireSession());

  app.route("/api/auth", authRoutes);
  app.route("/api/catalog", catalogRoutes);
  app.route("/api/library", libraryRoutes);
  app.route("/api/reviews", reviewRoutes);
  app.route("/api/images", imageRoutes);

  // Ahead of the static handler, so an unknown API path answers as an API
  // rather than with the SPA's index.html and a 200.
  app.all("/api/*", (c) => c.json({ error: "not found" }, 404));

  if (options.staticRoot !== undefined) {
    const root = options.staticRoot;
    app.use("/*", serveStatic({ root }));
    // Client-side routing: anything not matched above is the SPA's.
    app.get("*", serveStatic({ path: `${root}/index.html` }));
  }

  return app;
}
