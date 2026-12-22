import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Unit tests: pure logic from the website (tests/unit) and the scanner app (mobile/tests).
// No server, database or network needed. Run with `npm test`.
// The integration tests (website + app talking to a running server) have their own config:
// vitest.integration.config.mts. How to run both: docs/TESTING.md.

const root = fileURLToPath(new URL(".", import.meta.url))

export default defineConfig({
  // One TypeScript config for every test file, including mobile/ ones (whose own tsconfig
  // extends Expo settings that are only installed inside mobile/).
  tsconfig: "tsconfig.json",
  resolve: {
    alias: [
      // "@/lib/x" means the project root, as in tsconfig.json.
      { find: /^@\/(.*)$/, replacement: `${root}$1` },
      // Next.js provides this marker module at build time; tests run plain Node.
      { find: /^server-only$/, replacement: `${root}tests/support/server-only.ts` },
    ],
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "mobile/tests/**/*.test.ts"],
  },
})
