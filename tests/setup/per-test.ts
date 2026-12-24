import { afterAll, beforeEach, vi } from "vitest";
import { prisma } from "@/lib/prisma";

// Request-scoped after() cannot run outside Next: record its calls instead.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}));

beforeEach(async () => {
  // Every table hangs off users, so the cascade empties the whole database.
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "users" CASCADE');
});

afterAll(async () => {
  await prisma.$disconnect();
});
