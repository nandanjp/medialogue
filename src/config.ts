export const PORT = Number(process.env.PORT ?? 8080);

/** Injected at build time so a running pod can say which commit it is. */
export const BUILD_VERSION = process.env.BUILD_VERSION ?? "dev";
