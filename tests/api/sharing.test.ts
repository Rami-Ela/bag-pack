import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { GET as LIST_TRIPS } from "@/app/api/trips/route";
import { DELETE as REVOKE, POST as CREATE_INVITE } from "@/app/api/trips/[tripId]/invites/route";
import { POST as JOIN } from "@/app/api/invites/[token]/route";
import { DELETE as REMOVE_MEMBER } from "@/app/api/trips/[tripId]/members/[userId]/route";
import { DELETE as LEAVE } from "@/app/api/trips/[tripId]/membership/route";
import { addMember, createInviteRow, createTrip, createUser } from "../helpers/factories";
import { jsonRequest, params } from "../helpers/http";

vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: vi.fn(),
  getCurrentUser: vi.fn(),
  createSession: vi.fn(),
  deleteSession: vi.fn(),
}));
const actAs = (id: string | null) => vi.mocked(getCurrentUserId).mockResolvedValue(id);

describe("sharing routes", () => {
  let ownerId: string;
  let bId: string;
  let cId: string;
  let dId: string;
  let tripId: string;

  const createInvite = () =>
    CREATE_INVITE(jsonRequest(`/api/trips/${tripId}/invites`, "POST"), params({ tripId }));
  const revoke = () => REVOKE(jsonRequest(`/api/trips/${tripId}/invites`, "DELETE"), params({ tripId }));
  const join = (token: string) => JOIN(jsonRequest(`/api/invites/${token}`, "POST"), params({ token }));
  const removeMember = (userId: string) =>
    REMOVE_MEMBER(jsonRequest(`/api/trips/${tripId}/members/${userId}`, "DELETE"), params({ tripId, userId }));
  const leave = () => LEAVE(jsonRequest(`/api/trips/${tripId}/membership`, "DELETE"), params({ tripId }));
  const tokenOf = async (res: Response) => ((await res.json()) as { path: string }).path.split("/").pop()!;
  const memberIds = async () =>
    (await prisma.tripMember.findMany({ where: { tripId } })).map((m) => m.userId).sort();

  beforeEach(async () => {
    ownerId = (await createUser({ email: "a@example.com" })).id;
    bId = (await createUser({ email: "b@example.com" })).id;
    cId = (await createUser({ email: "c@example.com" })).id;
    dId = (await createUser({ email: "d@example.com" })).id;
    tripId = (await createTrip(ownerId)).id;
  });

  describe("POST /api/trips/[tripId]/invites", () => {
    it("gives the owner a 7-day link and stores only the token's hash", async () => {
      actAs(ownerId);
      const res = await createInvite();
      expect(res.status).toBe(201);
      const body = await res.json();

      expect(body.path).toMatch(/^\/join\/[A-Za-z0-9_-]{43}$/);
      const expected = Date.now() + 7 * 24 * 60 * 60 * 1000;
      expect(Math.abs(new Date(body.expiresAt).getTime() - expected)).toBeLessThan(60_000);
      const token = body.path.split("/").pop();
      const row = await prisma.tripInvite.findFirstOrThrow({ where: { tripId } });
      expect(row.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
      expect(Object.values(row)).not.toContain(token);
    });

    it("answers 404 to a member", async () => {
      await addMember(tripId, bId);
      actAs(bId);
      expect((await createInvite()).status).toBe(404);
    });
  });

  describe("DELETE /api/trips/[tripId]/invites", () => {
    it("answers 404 to a member", async () => {
      await addMember(tripId, bId);
      actAs(bId);
      expect((await revoke()).status).toBe(404);
    });

    it("revokes the owner's links: later joins get 404", async () => {
      actAs(ownerId);
      const token = await tokenOf(await createInvite());

      actAs(bId);
      expect((await join(token)).status).toBe(200);
      actAs(cId);
      expect((await join(token)).status).toBe(200);
      expect(await memberIds()).toEqual([bId, cId].sort());

      actAs(ownerId);
      expect((await revoke()).status).toBe(204);
      actAs(dId);
      expect((await join(token)).status).toBe(404);
      expect(await memberIds()).toEqual([bId, cId].sort());
    });
  });

  describe("POST /api/invites/[token]", () => {
    let token: string;

    beforeEach(async () => {
      actAs(ownerId);
      token = await tokenOf(await createInvite());
    });

    it("joins once, then is a no-op on a second call", async () => {
      actAs(bId);
      const first = await join(token);
      expect(first.status).toBe(200);
      expect(await first.json()).toEqual({ tripId });
      const second = await join(token);
      expect(second.status).toBe(200);
      expect(await memberIds()).toEqual([bId]);
    });

    it("answers 200 to the owner without adding a member", async () => {
      actAs(ownerId);
      const res = await join(token);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ tripId });
      expect(await memberIds()).toEqual([]);
    });

    it("answers 404 to expired, revoked and unknown tokens", async () => {
      const expired = await createInviteRow(tripId, ownerId, { expiresAt: new Date(Date.now() - 1000) });
      const revoked = await createInviteRow(tripId, ownerId, { revokedAt: new Date() });
      actAs(bId);
      for (const t of [expired, revoked, "a".repeat(43), "not-a-token"]) {
        const res = await join(t);
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: "Invite not found" });
      }
      expect(await memberIds()).toEqual([]);
    });
  });

  describe("membership", () => {
    beforeEach(async () => {
      await addMember(tripId, bId);
      await addMember(tripId, dId);
    });

    it("lets a member leave: the trip disappears from their list", async () => {
      actAs(bId);
      expect((await leave()).status).toBe(204);
      expect(await (await LIST_TRIPS()).json()).toEqual([]);
    });

    it("does not let the owner leave", async () => {
      actAs(ownerId);
      expect((await leave()).status).toBe(404);
    });

    it("lets the owner remove a member", async () => {
      actAs(ownerId);
      expect((await removeMember(bId)).status).toBe(204);
      expect(await memberIds()).toEqual([dId]);
    });

    it("answers 404 when the owner removes someone who is not a member", async () => {
      actAs(ownerId);
      const res = await removeMember(cId);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Member not found" });
    });

    it("does not let a member remove another member", async () => {
      actAs(bId);
      expect((await removeMember(dId)).status).toBe(404);
      expect(await memberIds()).toEqual([bId, dId].sort());
    });
  });
});
