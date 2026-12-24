// Plain ESM so vitest.config.mts can import it without a TypeScript loader.
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5433/bag_pack_test";
