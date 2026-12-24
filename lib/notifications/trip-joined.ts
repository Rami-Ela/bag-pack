import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { tripPath } from "@/lib/trips/paths";
import { sendPush } from "./web-push";

// Tells the trip owner, on each of their devices, that someone joined through a link.
// Never throws: it runs after the join response and a push failure is only logged.
export async function notifyOwnerOfJoin(
  tripId: string,
  joinerId: string,
): Promise<void> {
  try {
    const [trip, joiner] = await Promise.all([
      prisma.trip.findUnique({
        where: { id: tripId },
        select: {
          name: true,
          user: {
            select: {
              pushSubscriptions: {
                select: { endpoint: true, p256dh: true, auth: true },
              },
            },
          },
        },
      }),
      prisma.user.findUnique({
        where: { id: joinerId },
        select: { name: true, email: true },
      }),
    ]);
    if (!trip || !joiner || trip.user.pushSubscriptions.length === 0) return;

    const t = await getTranslations({ locale: "fr", namespace: "notifications" });
    const message = {
      title: t("tripJoined.title", { name: joiner.name || joiner.email }),
      body: t("tripJoined.body", { trip: trip.name }),
      url: tripPath(tripId),
      tag: `trip-joined-${tripId}-${joinerId}`,
    };

    await Promise.all(
      trip.user.pushSubscriptions.map(async (subscription) => {
        if ((await sendPush(subscription, message)) === "expired") {
          await prisma.pushSubscription.deleteMany({
            where: { endpoint: subscription.endpoint },
          });
        }
      }),
    );
  } catch (error) {
    console.error("Error notifying trip owner of a join:", error);
  }
}
