import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth/session";
import { unauthorized } from "@/lib/auth/api";
import { getTripAccess } from "@/lib/trips/access";
import { NextRequest, NextResponse } from "next/server";

// The owner removes a member; a member gets the same 404 as a stranger.
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ tripId: string; userId: string }> },
) {
  try {
    const currentUserId = await getCurrentUserId();
    if (!currentUserId) return unauthorized();

    const { tripId, userId } = await params;
    const access = await getTripAccess(tripId, currentUserId);
    if (access?.role !== "owner") {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    const { count } = await prisma.tripMember.deleteMany({
      where: { tripId, userId },
    });
    if (count === 0) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Error removing trip member:", error);
    return NextResponse.json(
      { error: "Failed to remove member" },
      { status: 500 },
    );
  }
}
