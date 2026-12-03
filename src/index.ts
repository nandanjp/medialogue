import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { BUILD_VERSION, PORT } from "./config.ts";
import { installShutdownHandlers } from "./shutdown.ts";

const server = serve({ fetch: createApp().fetch, port: PORT }, (info) => {
  console.log(`medialogue ${BUILD_VERSION} listening on :${info.port}`);
});

installShutdownHandlers(server);
