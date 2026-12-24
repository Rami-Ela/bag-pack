import { generateToken, hashToken } from "@/lib/auth/token";
import { prisma } from "@/lib/prisma";

export function createUser({ email, name }: { email: string; name?: string }) {
  return prisma.user.create({
    data: { email, name: name ?? null, passwordHash: "x" },
  });
}

export function createTrip(
  ownerId: string,
  { name, startDate }: { name?: string; startDate?: Date } = {},
) {
  return prisma.trip.create({
    data: { userId: ownerId, name: name ?? "Trip", startDate: startDate ?? null },
  });
}

export function createCategory(userId: string, name: string) {
  return prisma.itemCategory.create({ data: { userId, name } });
}

export function createItem(
  tripId: string,
  { name, categoryId }: { name?: string; categoryId?: string } = {},
) {
  return prisma.packingListItem.create({
    data: { tripId, name: name ?? "Item", categoryId: categoryId ?? null },
  });
}

export function addMember(tripId: string, userId: string) {
  return prisma.tripMember.create({ data: { tripId, userId } });
}

// Inserts an invite row directly, to build expired or revoked links; returns the raw token.
export async function createInviteRow(
  tripId: string,
  ownerId: string,
  { expiresAt, revokedAt }: { expiresAt?: Date; revokedAt?: Date } = {},
) {
  const token = generateToken();
  await prisma.tripInvite.create({
    data: {
      tripId,
      createdById: ownerId,
      tokenHash: hashToken(token),
      expiresAt: expiresAt ?? new Date(Date.now() + 60_000),
      revokedAt: revokedAt ?? null,
    },
  });
  return token;
}
