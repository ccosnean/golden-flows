import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    coverage: {
      // The pages are checked in a real browser, in e2e.
      include: [
        "src/filters.ts",
        "src/search.ts",
        "src/address.ts",
        "src/format.ts",
        "src/variants.ts",
        "src/pull.ts",
      ],
      reporter: ["text-summary", "lcov"],
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
    },
  },
});
