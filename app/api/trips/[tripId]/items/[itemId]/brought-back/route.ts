import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth/session";
import { unauthorized } from "@/lib/auth/api";
import { getTripAccess } from "@/lib/trips/access";
import { NextRequest, NextResponse } from "next/server";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ tripId: string; itemId: string }> },
) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return unauthorized();

    const { tripId, itemId } = await params;
    const { broughtBack } = await req.json();

    if (typeof broughtBack !== "boolean") {
      return NextResponse.json(
        { error: "broughtBack must be a boolean" },
        { status: 400 },
      );
    }

    // Item belongs to a trip the user can access.
    const access = await getTripAccess(tripId, userId);
    const item =
      access &&
      (await prisma.packingListItem.findFirst({ where: { id: itemId, tripId } }));

    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    const updatedItem = await prisma.packingListItem.update({
      where: { id: itemId },
      data: { broughtBack },
      include: {
        category: true,
        template: true,
      },
    });

    return NextResponse.json(updatedItem);
  } catch (error) {
    console.error("Error updating item brought back status:", error);
    return NextResponse.json(
      { error: "Failed to update item" },
      { status: 500 },
    );
  }
}
