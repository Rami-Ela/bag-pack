import { defineConfig } from "vitest/config";
import { TEST_DATABASE_URL } from "./tests/setup/db-url.mjs";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    globalSetup: ["./tests/setup/global-setup.ts"],
    setupFiles: ["./tests/setup/per-test.ts"],
    // Every test file shares one database, truncated before each test.
    fileParallelism: false,
    env: { DATABASE_URL: TEST_DATABASE_URL },
  },
});
