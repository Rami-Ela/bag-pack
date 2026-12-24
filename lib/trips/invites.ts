import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateToken, hashToken } from "@/lib/auth/token";
import { notifyOwnerOfJoin } from "@/lib/notifications/trip-joined";

// An invite link is valid 7 days and reusable by several people until revoked.
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Shape of generateToken(): 32 bytes in base64url. Anything else is never looked up.
const INVITE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && INVITE_TOKEN.test(value);
}

export async function createInvite(
  tripId: string,
  createdById: string,
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
  await prisma.tripInvite.create({
    data: { tripId, createdById, tokenHash: hashToken(token), expiresAt },
  });
  return { token, expiresAt };
}

// Disables every link of the trip at once; there is no per-link revocation.
export async function revokeInvites(tripId: string): Promise<void> {
  await prisma.tripInvite.updateMany({
    where: { tripId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export interface ValidInvite {
  tripId: string;
  tripName: string;
  ownerId: string;
  ownerName: string | null;
}

// Expired, revoked and unknown tokens all give null: callers show one message for the three.
export async function findValidInvite(token: string): Promise<ValidInvite | null> {
  if (!isInviteToken(token)) return null;
  const invite = await prisma.tripInvite.findFirst({
    where: {
      tokenHash: hashToken(token),
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: {
      trip: {
        select: { id: true, name: true, user: { select: { id: true, name: true } } },
      },
    },
  });
  if (!invite) return null;
  const { trip } = invite;
  return {
    tripId: trip.id,
    tripName: trip.name,
    ownerId: trip.user.id,
    ownerName: trip.user.name,
  };
}

// joined is true only when a membership was created: the owner and existing members are
// no-ops. Must run in a request (route handler or server action), for after().
export async function joinTripByInvite(
  token: string,
  userId: string,
): Promise<{ tripId: string; joined: boolean } | null> {
  const invite = await findValidInvite(token);
  if (!invite) return null;
  if (invite.ownerId === userId) return { tripId: invite.tripId, joined: false };

  const { count } = await prisma.tripMember.createMany({
    data: [{ tripId: invite.tripId, userId }],
    skipDuplicates: true,
  });
  const joined = count === 1;
  // After the response: a slow or failing push must not delay or fail the join.
  if (joined) after(() => notifyOwnerOfJoin(invite.tripId, userId));
  return { tripId: invite.tripId, joined };
}
