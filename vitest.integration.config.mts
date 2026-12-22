import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Integration tests: the scanner app's API and the website, against a running development
// server that uses the throwaway database "devevent_e2e" (never the real one). Run with
// `npm run test:integration` after starting the server as docs/TESTING.md describes.

const root = fileURLToPath(new URL(".", import.meta.url))

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\/(.*)$/, replacement: `${root}$1` },
      { find: /^server-only$/, replacement: `${root}tests/support/server-only.ts` },
    ],
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: ["tests/support/load-env.ts"],
    // One file at a time, in order: they share the test database and authenticator time windows.
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
})
