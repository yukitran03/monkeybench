import { defineConfig } from "vitest/config";

export const config = defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
    environment: "node",
  },
});

export default config;
