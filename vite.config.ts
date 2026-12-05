import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { themeInitScript } from "@kujoforall/paper-ui/lib/theme";
import { defineConfig, type Plugin } from "vite";

/** The kit's theme script as /theme-init.js: a file, since the CSP allows scripts from this site only. It runs before first paint, with this app's key. */
const themeInit = (): Plugin => {
  const source = themeInitScript("medialogue-theme");
  return {
    name: "theme-init",
    configureServer(server) {
      server.middlewares.use("/theme-init.js", (_req, res) => {
        res.setHeader("content-type", "text/javascript");
        res.end(source);
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "theme-init.js", source });
    },
  };
};

export default defineConfig({
  root: "web",
  plugins: [react(), tailwindcss(), themeInit()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./web/src", import.meta.url)) },
  },
  build: {
    // Served by Hono from the same container.
    outDir: "../dist/public",
    emptyOutDir: true,
  },
  server: {
    // The browser stays on :5173, so the session cookie and the OAuth redirect
    // (PUBLIC_ORIGIN's default) are on the origin it is actually using.
    proxy: { "/api": "http://localhost:8080", "/health": "http://localhost:8080" },
  },
});
