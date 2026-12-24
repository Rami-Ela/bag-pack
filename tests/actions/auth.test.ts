import { beforeEach, describe, expect, it, vi } from "vitest";
import { login, signup } from "@/app/actions/auth";
import { hashPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/prisma";
import { createInvite } from "@/lib/trips/invites";
import { createInviteRow, createTrip, createUser } from "../helpers/factories";

vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: vi.fn(),
  getCurrentUser: vi.fn(),
  createSession: vi.fn(),
  deleteSession: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

const PASSWORD = "correct-horse-battery";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("auth actions with an invite", () => {
  let tripId: string;
  let validToken: string;
  let revokedToken: string;

  beforeEach(async () => {
    const ownerId = (await createUser({ email: "owner@example.com" })).id;
    tripId = (await createTrip(ownerId)).id;
    validToken = (await createInvite(tripId, ownerId)).token;
    revokedToken = await createInviteRow(tripId, ownerId, { revokedAt: new Date() });
  });

  const isMember = async (email: string) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    return (await prisma.tripMember.count({ where: { tripId, userId: user.id } })) === 1;
  };

  describe("signup", () => {
    const submit = (fields: Record<string, string>) =>
      signup(undefined, form({ email: "new@example.com", password: PASSWORD, ...fields }));

    it("joins the trip and lands in it with a valid invite", async () => {
      await expect(submit({ invite: validToken })).rejects.toThrow(`REDIRECT:/trips/${tripId}`);
      expect(await isMember("new@example.com")).toBe(true);
    });

    it("creates the account and goes back to the invite page when the invite is revoked", async () => {
      await expect(submit({ invite: revokedToken })).rejects.toThrow(`REDIRECT:/join/${revokedToken}`);
      expect(await isMember("new@example.com")).toBe(false);
    });

    it("goes home without an invite", async () => {
      await expect(submit({})).rejects.toThrow(/^REDIRECT:\/$/);
      expect(await prisma.user.count({ where: { email: "new@example.com" } })).toBe(1);
    });

    it("ignores an invite that is not a token", async () => {
      await expect(submit({ invite: "//evil.example" })).rejects.toThrow(/^REDIRECT:\/$/);
    });
  });

  describe("login", () => {
    beforeEach(async () => {
      await prisma.user.create({
        data: { email: "member@example.com", passwordHash: await hashPassword(PASSWORD) },
      });
    });

    const submit = (fields: Record<string, string>) =>
      login(undefined, form({ email: "member@example.com", password: PASSWORD, ...fields }));

    it("joins the trip and lands in it with a valid invite", async () => {
      await expect(submit({ invite: validToken })).rejects.toThrow(`REDIRECT:/trips/${tripId}`);
      expect(await isMember("member@example.com")).toBe(true);
    });

    it("goes back to the invite page when the invite is revoked", async () => {
      await expect(submit({ invite: revokedToken })).rejects.toThrow(`REDIRECT:/join/${revokedToken}`);
      expect(await isMember("member@example.com")).toBe(false);
    });

    it("goes home without an invite", async () => {
      await expect(submit({})).rejects.toThrow(/^REDIRECT:\/$/);
    });

    it("ignores an invite that is not a token", async () => {
      await expect(submit({ invite: "//evil.example" })).rejects.toThrow(/^REDIRECT:\/$/);
    });

    it("still rejects wrong credentials before looking at the invite", async () => {
      const result = await login(
        undefined,
        form({ email: "member@example.com", password: "wrong", invite: validToken }),
      );
      expect(result).toEqual({ error: "invalidCredentials" });
      expect(await isMember("member@example.com")).toBe(false);
    });
  });
});
