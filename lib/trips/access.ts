import type { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";

// Every trip route resolves the caller's rights here: owner, member, or no access (404).
export type TripRole = "owner" | "member";

export interface TripAccess {
  role: TripRole;
  ownerId: string;
}

export function accessibleTripsWhere(userId: string): Prisma.TripWhereInput {
  return { OR: [{ userId }, { members: { some: { userId } } }] };
}

export async function getTripAccess(
  tripId: string,
  userId: string,
): Promise<TripAccess | null> {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, ...accessibleTripsWhere(userId) },
    select: { userId: true },
  });
  if (!trip) return null;
  return { role: trip.userId === userId ? "owner" : "member", ownerId: trip.userId };
}
