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
    // Every field is optional: only those present in the body are changed.
    // categoryId null moves the item to "Other".
    const { name, categoryId, quantity } = await req.json();
    const data: { name?: string; categoryId?: string | null; quantity?: number } =
      {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return NextResponse.json(
          { error: "name must be a non-empty string" },
          { status: 400 },
        );
      }
      data.name = name.trim();
    }

    if (quantity !== undefined) {
      if (!Number.isInteger(quantity) || quantity < 1) {
        return NextResponse.json(
          { error: "quantity must be an integer >= 1" },
          { status: 400 },
        );
      }
      data.quantity = quantity;
    }

    if (categoryId !== undefined) {
      if (categoryId !== null && typeof categoryId !== "string") {
        return NextResponse.json(
          { error: "categoryId must be a string or null" },
          { status: 400 },
        );
      }
      data.categoryId = categoryId;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "nothing to update: name, categoryId or quantity expected" },
        { status: 400 },
      );
    }

    // Item belongs to a trip the user can access.
    const access = await getTripAccess(tripId, userId);
    const item =
      access &&
      (await prisma.packingListItem.findFirst({ where: { id: itemId, tripId } }));
    if (!access || !item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    // Items on a trip use its owner's categories, whoever edits them.
    if (
      data.categoryId &&
      !(await prisma.itemCategory.findFirst({
        where: { id: data.categoryId, userId: access.ownerId },
      }))
    ) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 },
      );
    }

    const updated = await prisma.packingListItem.update({
      where: { id: itemId },
      data,
      include: { category: { select: { id: true, name: true } } },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error updating item:", error);
    return NextResponse.json(
      { error: "Failed to update item" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ tripId: string; itemId: string }> },
) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return unauthorized();

    const { tripId, itemId } = await params;

    // Item belongs to a trip the user can access.
    const access = await getTripAccess(tripId, userId);
    const item =
      access &&
      (await prisma.packingListItem.findFirst({ where: { id: itemId, tripId } }));
    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    await prisma.packingListItem.delete({ where: { id: itemId } });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Error deleting item:", error);
    return NextResponse.json(
      { error: "Failed to delete item" },
      { status: 500 },
    );
  }
}
