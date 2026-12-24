import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { accessibleTripsWhere, getTripAccess } from "@/lib/trips/access";
import { addMember, createTrip, createUser } from "../helpers/factories";

describe("trip access", () => {
  let ownerId: string;
  let memberId: string;
  let strangerId: string;
  let tripId: string;

  beforeEach(async () => {
    ownerId = (await createUser({ email: "owner@example.com" })).id;
    memberId = (await createUser({ email: "member@example.com" })).id;
    strangerId = (await createUser({ email: "stranger@example.com" })).id;
    tripId = (await createTrip(ownerId)).id;
    await addMember(tripId, memberId);
  });

  it("gives the owner the owner role", async () => {
    expect(await getTripAccess(tripId, ownerId)).toEqual({ role: "owner", ownerId });
  });

  it("gives a member the member role with the trip owner", async () => {
    expect(await getTripAccess(tripId, memberId)).toEqual({ role: "member", ownerId });
  });

  it("gives a stranger no access", async () => {
    expect(await getTripAccess(tripId, strangerId)).toBeNull();
  });

  it("gives no access to an unknown trip", async () => {
    expect(await getTripAccess("unknown-trip", ownerId)).toBeNull();
  });

  it("lists only trips the user owns or is a member of", async () => {
    const ownTrip = await createTrip(memberId, { name: "Own" });
    await createTrip(strangerId, { name: "Other" });

    const trips = await prisma.trip.findMany({ where: accessibleTripsWhere(memberId) });

    expect(trips.map((t) => t.id).sort()).toEqual([tripId, ownTrip.id].sort());
  });
});
