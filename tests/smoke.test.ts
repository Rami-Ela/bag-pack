import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createUser } from "./helpers/factories";

describe("test database", () => {
  it("persists rows created by a test", async () => {
    await createUser({ email: "a@example.com" });
    expect(await prisma.user.count()).toBe(1);
  });

  it("starts each test from an empty database", async () => {
    expect(await prisma.user.count()).toBe(0);
  });
});
