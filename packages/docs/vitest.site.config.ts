import { defineConfig } from "vitest/config";

// Tests of the built site (dist/public) in real browsers.
export default defineConfig({
  test: { include: ["site-tests/**/*.test.ts"], testTimeout: 60_000, hookTimeout: 60_000 },
});
