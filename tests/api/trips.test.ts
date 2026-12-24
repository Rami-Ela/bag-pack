import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { GET, POST } from "@/app/api/trips/route";
import { DELETE, PATCH } from "@/app/api/trips/[tripId]/route";
import { addMember, createItem, createTrip, createUser } from "../helpers/factories";
import { jsonRequest, params } from "../helpers/http";

vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: vi.fn(),
  getCurrentUser: vi.fn(),
  createSession: vi.fn(),
  deleteSession: vi.fn(),
}));
const actAs = (id: string | null) => vi.mocked(getCurrentUserId).mockResolvedValue(id);

describe("trip routes", () => {
  let owner: { id: string; name: string | null; email: string };
  let member: { id: string; name: string | null; email: string };
  let strangerId: string;
  let tripId: string;

  beforeEach(async () => {
    const a = await createUser({ email: "a@example.com", name: "Alice" });
    const b = await createUser({ email: "b@example.com" });
    owner = { id: a.id, name: a.name, email: a.email };
    member = { id: b.id, name: b.name, email: b.email };
    strangerId = (await createUser({ email: "c@example.com" })).id;
    tripId = (await createTrip(owner.id, { name: "Rome" })).id;
    await addMember(tripId, member.id);
    await createItem(tripId, { name: "Passport" });
  });

  describe("GET /api/trips", () => {
    it("lists a shared trip for a member with its participants and no owner-internal fields", async () => {
      actAs(member.id);
      const res = await GET();
      expect(res.status).toBe(200);
      const trips = await res.json();

      expect(trips).toHaveLength(1);
      expect(trips[0]).toMatchObject({
        id: tripId,
        isOwner: false,
        owner,
        members: [member],
        items: [expect.objectContaining({ name: "Passport" })],
      });
      expect(trips[0]).not.toHaveProperty("userId");
      expect(trips[0]).not.toHaveProperty("reminderSentFor");
    });

    it("marks the trip as owned for its owner", async () => {
      actAs(owner.id);
      const trips = await (await GET()).json();
      expect(trips[0]).toMatchObject({ id: tripId, isOwner: true });
    });

    it("hides the trip from a stranger", async () => {
      actAs(strangerId);
      expect(await (await GET()).json()).toEqual([]);
    });
  });

  describe("POST /api/trips", () => {
    it("returns the new trip as owned with no members", async () => {
      actAs(owner.id);
      const res = await POST(jsonRequest("/api/trips", "POST", { name: "Lisbon" }));
      expect(res.status).toBe(201);
      expect(await res.json()).toMatchObject({
        name: "Lisbon",
        isOwner: true,
        owner,
        members: [],
        items: [],
      });
    });
  });

  describe("PATCH /api/trips/[tripId]", () => {
    const dates = { startDate: "2027-01-10", endDate: "2027-01-12" };

    it("answers 404 to a member and leaves the dates untouched", async () => {
      actAs(member.id);
      const res = await PATCH(jsonRequest(`/api/trips/${tripId}`, "PATCH", dates), params({ tripId }));
      expect(res.status).toBe(404);
      expect((await prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).startDate).toBeNull();
    });

    it("answers 404 to a stranger", async () => {
      actAs(strangerId);
      const res = await PATCH(jsonRequest(`/api/trips/${tripId}`, "PATCH", dates), params({ tripId }));
      expect(res.status).toBe(404);
    });

    it("lets the owner change the dates and returns the trip shape", async () => {
      actAs(owner.id);
      const res = await PATCH(jsonRequest(`/api/trips/${tripId}`, "PATCH", dates), params({ tripId }));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({ isOwner: true, members: [member] });
      expect(body.startDate).toBe("2027-01-10T00:00:00.000Z");
      expect(body).not.toHaveProperty("userId");
    });
  });

  describe("DELETE /api/trips/[tripId]", () => {
    it("answers 404 to a member and keeps the trip", async () => {
      actAs(member.id);
      const res = await DELETE(jsonRequest(`/api/trips/${tripId}`, "DELETE"), params({ tripId }));
      expect(res.status).toBe(404);
      expect(await prisma.trip.count({ where: { id: tripId } })).toBe(1);
    });

    it("lets the owner delete the trip", async () => {
      actAs(owner.id);
      const res = await DELETE(jsonRequest(`/api/trips/${tripId}`, "DELETE"), params({ tripId }));
      expect(res.status).toBe(204);
      expect(await prisma.trip.count({ where: { id: tripId } })).toBe(0);
    });
  });
});
