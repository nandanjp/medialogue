import { Hono } from "hono";
import { BUILD_VERSION } from "./config.ts";
import { isReady } from "./readiness.ts";

export function createApp(): Hono {
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok", version: BUILD_VERSION }));

  // Answers 200 even while draining. A draining pod is alive, and restarting
  // it would drop the in-flight requests shutdown is waiting on.
  app.get("/health/live", (c) => c.json({ status: "ok" }));

  // Reflects only this process, never an upstream: at one replica, failing
  // readiness during someone else's outage would take the whole site down.
  app.get("/health/ready", (c) =>
    isReady() ? c.json({ status: "ready" }) : c.json({ status: "draining" }, 503),
  );

  return app;
}
