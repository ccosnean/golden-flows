import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    coverage: {
      include: ["src/**/*.ts"],
      exclude: ["src/firebase.ts", "src/login", "src/settings.ts"],
      reporter: ["text-summary", "lcov"],
      // The branches left are fallbacks the type checker asks for and data never reaches.
      thresholds: { statements: 95, branches: 90, functions: 95, lines: 95 },
    },
  },
});
