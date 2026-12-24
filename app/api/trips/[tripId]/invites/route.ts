import { getCurrentUserId } from "@/lib/auth/session";
import { unauthorized } from "@/lib/auth/api";
import { getTripAccess } from "@/lib/trips/access";
import { createInvite, revokeInvites } from "@/lib/trips/invites";
import { NextRequest, NextResponse } from "next/server";

type Params = { params: Promise<{ tripId: string }> };

// Owner only: a member gets the same 404 as a stranger.
async function ownerAccess(tripId: string, userId: string) {
  const access = await getTripAccess(tripId, userId);
  return access?.role === "owner";
}

export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return unauthorized();

    const { tripId } = await params;
    if (!(await ownerAccess(tripId, userId))) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    const { token, expiresAt } = await createInvite(tripId, userId);
    return NextResponse.json(
      { path: `/join/${token}`, expiresAt },
      { status: 201 },
    );
  } catch (error) {
    console.error("Error creating trip invite:", error);
    return NextResponse.json(
      { error: "Failed to create invite" },
      { status: 500 },
    );
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return unauthorized();

    const { tripId } = await params;
    if (!(await ownerAccess(tripId, userId))) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    await revokeInvites(tripId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Error revoking trip invites:", error);
    return NextResponse.json(
      { error: "Failed to revoke invites" },
      { status: 500 },
    );
  }
}
