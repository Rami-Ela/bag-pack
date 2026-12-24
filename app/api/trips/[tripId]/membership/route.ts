import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth/session";
import { unauthorized } from "@/lib/auth/api";
import { getTripAccess } from "@/lib/trips/access";
import { NextRequest, NextResponse } from "next/server";

// A member leaves the trip. The owner cannot leave (404), only delete the trip.
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return unauthorized();

    const { tripId } = await params;
    const access = await getTripAccess(tripId, userId);
    if (access?.role !== "member") {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    await prisma.tripMember.deleteMany({ where: { tripId, userId } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Error leaving trip:", error);
    return NextResponse.json(
      { error: "Failed to leave trip" },
      { status: 500 },
    );
  }
}
