import { getCurrentUserId } from "@/lib/auth/session";
import { unauthorized } from "@/lib/auth/api";
import { joinTripByInvite } from "@/lib/trips/invites";
import { NextRequest, NextResponse } from "next/server";

// Joining twice, or as the owner, succeeds without adding a membership.
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return unauthorized();

    const { token } = await params;
    const result = await joinTripByInvite(token, userId);
    if (!result) {
      return NextResponse.json({ error: "Invite not found" }, { status: 404 });
    }

    return NextResponse.json({ tripId: result.tripId });
  } catch (error) {
    console.error("Error joining trip:", error);
    return NextResponse.json(
      { error: "Failed to join trip" },
      { status: 500 },
    );
  }
}
