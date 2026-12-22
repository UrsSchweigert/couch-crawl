import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/test/**/*.test.ts",
      "apps/*/test/**/*.test.ts",
      "services/*/test/**/*.test.ts",
      "tools/**/*.test.ts",
      "infra/**/*.test.ts",
    ],
    environment: "node",
  },
});
