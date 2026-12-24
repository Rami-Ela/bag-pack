import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/auth/session";
import { unauthorized } from "@/lib/auth/api";
import { getTripAccess } from "@/lib/trips/access";
import { NextRequest, NextResponse } from "next/server";

// With ?tripId=, the trip owner's categories (items on a trip use them); otherwise the caller's.
export async function GET(req: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return unauthorized();

    let ownerId = userId;
    const tripId = req.nextUrl.searchParams.get("tripId");
    if (tripId !== null) {
      const access = await getTripAccess(tripId, userId);
      if (!access) {
        return NextResponse.json({ error: "Trip not found" }, { status: 404 });
      }
      ownerId = access.ownerId;
    }

    const categories = await prisma.itemCategory.findMany({
      where: { userId: ownerId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true },
    });
    return NextResponse.json(categories);
  } catch (error) {
    console.error("Error fetching categories:", error);
    return NextResponse.json(
      { error: "Failed to fetch categories" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return unauthorized();

    const { name, color } = await req.json();

    if (!name) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }

    const category = await prisma.itemCategory.create({
      data: {
        userId,
        name,
        color: color || "#3B82F6",
      },
    });

    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    console.error("Error creating category:", error);
    return NextResponse.json(
      { error: "Failed to create category" },
      { status: 500 },
    );
  }
}
