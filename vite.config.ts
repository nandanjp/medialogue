import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "web",
  plugins: [react(), tailwindcss()],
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
