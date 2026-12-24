import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendPush } from "@/lib/notifications/web-push";
import {
  createInvite,
  findValidInvite,
  INVITE_TTL_MS,
  isInviteToken,
  joinTripByInvite,
  revokeInvites,
} from "@/lib/trips/invites";
import { createInviteRow, createTrip, createUser } from "../helpers/factories";

vi.mock("@/lib/notifications/web-push", () => ({ sendPush: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

describe("trip invites", () => {
  let ownerId: string;
  let tripId: string;

  beforeEach(async () => {
    ownerId = (await createUser({ email: "a@example.com", name: "Alice" })).id;
    tripId = (await createTrip(ownerId, { name: "Rome" })).id;
  });

  describe("isInviteToken", () => {
    it("accepts a generated token and rejects anything else", async () => {
      const { token } = await createInvite(tripId, ownerId);
      expect(isInviteToken(token)).toBe(true);
      expect(isInviteToken("//evil.example")).toBe(false);
      expect(isInviteToken(`${token}x`)).toBe(false);
      expect(isInviteToken(undefined)).toBe(false);
    });
  });

  describe("createInvite", () => {
    it("stores only the token's SHA-256 with a 7-day expiry", async () => {
      const before = Date.now();
      const { token, expiresAt } = await createInvite(tripId, ownerId);

      expect(Math.abs(expiresAt.getTime() - (before + INVITE_TTL_MS))).toBeLessThan(60_000);
      const row = await prisma.tripInvite.findFirstOrThrow({ where: { tripId } });
      expect(row.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
      expect(row.createdById).toBe(ownerId);
      expect(Object.values(row)).not.toContain(token);
    });
  });

  describe("findValidInvite", () => {
    it("returns the trip and its owner for a valid token", async () => {
      const { token } = await createInvite(tripId, ownerId);
      expect(await findValidInvite(token)).toEqual({
        tripId,
        tripName: "Rome",
        ownerId,
        ownerName: "Alice",
      });
    });

    it("returns null for an expired token", async () => {
      const token = await createInviteRow(tripId, ownerId, { expiresAt: new Date(Date.now() - 1000) });
      expect(await findValidInvite(token)).toBeNull();
    });

    it("returns null for a revoked token", async () => {
      const token = await createInviteRow(tripId, ownerId, { revokedAt: new Date() });
      expect(await findValidInvite(token)).toBeNull();
    });

    it("returns null for an unknown token", async () => {
      expect(await findValidInvite("a".repeat(43))).toBeNull();
    });
  });

  describe("joinTripByInvite", () => {
    let bId: string;
    let cId: string;

    beforeEach(async () => {
      bId = (await createUser({ email: "b@example.com" })).id;
      cId = (await createUser({ email: "c@example.com" })).id;
    });

    it("lets several users join with the same link", async () => {
      const { token } = await createInvite(tripId, ownerId);
      expect(await joinTripByInvite(token, bId)).toEqual({ tripId, joined: true });
      expect(await joinTripByInvite(token, cId)).toEqual({ tripId, joined: true });
      expect(await prisma.tripMember.count({ where: { tripId } })).toBe(2);
    });

    it("is a no-op when a member joins again", async () => {
      const { token } = await createInvite(tripId, ownerId);
      await joinTripByInvite(token, bId);
      expect(await joinTripByInvite(token, bId)).toEqual({ tripId, joined: false });
      expect(await prisma.tripMember.count({ where: { tripId } })).toBe(1);
    });

    it("does not make the owner a member", async () => {
      const { token } = await createInvite(tripId, ownerId);
      expect(await joinTripByInvite(token, ownerId)).toEqual({ tripId, joined: false });
      expect(await prisma.tripMember.count()).toBe(0);
    });

    describe("owner notification", () => {
      beforeEach(async () => {
        vi.mocked(after).mockClear();
        vi.mocked(sendPush).mockReset().mockResolvedValue("sent");
        await prisma.pushSubscription.create({
          data: { userId: ownerId, endpoint: "https://push.example/owner", p256dh: "p", auth: "a" },
        });
      });

      it("schedules one push to the owner after a new join", async () => {
        const { token } = await createInvite(tripId, ownerId);
        await joinTripByInvite(token, bId);

        expect(after).toHaveBeenCalledTimes(1);
        const callback = vi.mocked(after).mock.calls[0][0] as () => Promise<void>;
        await callback();
        expect(vi.mocked(sendPush).mock.calls.map(([t]) => t.endpoint)).toEqual([
          "https://push.example/owner",
        ]);
      });

      it("schedules nothing on a re-join or an owner join", async () => {
        const { token } = await createInvite(tripId, ownerId);
        await joinTripByInvite(token, bId);
        vi.mocked(after).mockClear();

        await joinTripByInvite(token, bId);
        await joinTripByInvite(token, ownerId);

        expect(after).not.toHaveBeenCalled();
      });
    });

    it("refuses every link of the trip once revoked", async () => {
      const first = await createInvite(tripId, ownerId);
      const second = await createInvite(tripId, ownerId);
      await revokeInvites(tripId);

      expect(await joinTripByInvite(first.token, bId)).toBeNull();
      expect(await joinTripByInvite(second.token, bId)).toBeNull();
      expect(await prisma.tripMember.count()).toBe(0);
    });
  });
});
