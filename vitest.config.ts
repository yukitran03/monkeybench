import { defineConfig } from "vitest/config";

export const config = defineConfig({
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
