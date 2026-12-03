import { Hono } from "hono";
import { BUILD_VERSION } from "./config.ts";

export function createApp(): Hono {
  const app = new Hono();

  app.get("/health", (c) => c.json({ status: "ok", version: BUILD_VERSION }));

  return app;
}
