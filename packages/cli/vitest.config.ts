import { execFileSync } from "node:child_process";
import { delimiter } from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Where git itself is. The tests start it hundreds of times, and what comes first in PATH can be a
 * slow wrapper around it.
 */
const git = execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim();

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    env: { PATH: [git, process.env["PATH"]].join(delimiter) },
    coverage: {
      include: ["src/**/*.ts"],
      // Runs only inside the binary, and scripts/binary.ts tries that.
      exclude: ["src/binary.ts"],
      reporter: ["text-summary", "lcov"],
      // The branches left are fallbacks the type checker asks for and data never reaches,
      // and the `serve` command, which e2e runs.
      thresholds: { statements: 95, branches: 85, functions: 90, lines: 95 },
    },
  },
});
