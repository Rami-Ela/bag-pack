import type { Prisma } from "@/app/generated/prisma/client";

// Single response shape for every route returning a trip (list, create, date change).
const participantSelect = { id: true, name: true, email: true } as const;

export const tripInclude = {
  items: {
    include: { category: { select: { id: true, name: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  },
  user: { select: participantSelect },
  members: {
    select: { user: { select: participantSelect } },
    orderBy: { createdAt: "asc" },
  },
} satisfies Prisma.TripInclude;

type TripWithParticipants = Prisma.TripGetPayload<{ include: typeof tripInclude }>;

// Fields are listed explicitly: owner-internal ones (userId, reminderSentFor) never leak,
// including columns added later.
export function toTripDto(trip: TripWithParticipants, viewerId: string) {
  return {
    id: trip.id,
    name: trip.name,
    destination: trip.destination,
    startDate: trip.startDate,
    endDate: trip.endDate,
    createdAt: trip.createdAt,
    updatedAt: trip.updatedAt,
    items: trip.items,
    isOwner: trip.userId === viewerId,
    owner: trip.user,
    members: trip.members.map((m) => m.user),
  };
}
