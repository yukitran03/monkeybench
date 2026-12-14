import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export const config = defineConfig({
  // The web app's own import alias, so its components can be rendered in tests.
  resolve: { alias: { "@": fileURLToPath(new URL("./apps/web/src", import.meta.url)) } },
  test: {
    include: [
      "packages/*/test/**/*.test.ts",
      "apps/*/test/**/*.test.ts",
      "examples/test/**/*.test.ts",
      "scripts/test/**/*.test.ts",
    ],
    environment: "node",
    // PGlite-backed tests start an in-memory Postgres each; under a full parallel run they need more than 5 s.
    testTimeout: 30_000,
  },
});

export default config;
