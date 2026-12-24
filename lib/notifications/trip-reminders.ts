import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { tripPath } from "@/lib/trips/paths";
import { tomorrowStartDate } from "./reminder-schedule";
import { PushResult, PushTarget, sendPush } from "./web-push";

export interface TripRemindersSummary {
  trips: number;
  sent: number;
  expired: number;
  failed: number;
}

const subscriptionSelect = {
  pushSubscriptions: { select: { endpoint: true, p256dh: true, auth: true } },
} as const;

const hasSubscription = { pushSubscriptions: { some: {} } } as const;

// Every participant's devices: the owner's and each member's, once per endpoint (a device
// shared by two participants gets a single push).
export function reminderTargets(trip: {
  user: { pushSubscriptions: PushTarget[] };
  members: { user: { pushSubscriptions: PushTarget[] } }[];
}): PushTarget[] {
  const all = [trip.user, ...trip.members.map((m) => m.user)].flatMap(
    (participant) => participant.pushSubscriptions,
  );
  return [...new Map(all.map((s) => [s.endpoint, s])).values()];
}

// Sends one notification per device of every participant for every trip departing
// tomorrow. A trip is marked once at least one device received it, so re-running the job
// the same day is harmless (a participant whose push failed is not retried).
export async function sendTripReminders(
  now: Date = new Date(),
): Promise<TripRemindersSummary> {
  const startDate = tomorrowStartDate(now);
  const trips = await prisma.trip.findMany({
    where: {
      startDate,
      AND: [
        // SQL "<>" never matches NULL, hence the explicit null branch.
        { OR: [{ reminderSentFor: null }, { reminderSentFor: { not: startDate } }] },
        // At least one participant can receive it.
        {
          OR: [
            { user: hasSubscription },
            { members: { some: { user: hasSubscription } } },
          ],
        },
      ],
    },
    select: {
      id: true,
      name: true,
      _count: { select: { items: { where: { packed: false } } } },
      user: { select: subscriptionSelect },
      members: { select: { user: { select: subscriptionSelect } } },
    },
  });

  const t = await getTranslations({ locale: "fr", namespace: "notifications" });
  const summary: TripRemindersSummary = {
    trips: trips.length,
    sent: 0,
    expired: 0,
    failed: 0,
  };

  for (const trip of trips) {
    const message = {
      title: t("tripReminder.title", { name: trip.name }),
      body: t("tripReminder.body"),
      url: tripPath(trip.id),
      tag: `trip-reminder-${trip.id}`,
    };

    const results: PushResult[] = await Promise.all(
      reminderTargets(trip).map(async (subscription) => {
        const result = await sendPush(subscription, message);
        if (result === "expired") {
          // deleteMany: another trip of the same participant may have removed it already.
          await prisma.pushSubscription.deleteMany({
            where: { endpoint: subscription.endpoint },
          });
        }
        return result;
      }),
    );

    for (const result of results) summary[result] += 1;
    if (results.includes("sent")) {
      await prisma.trip.update({
        where: { id: trip.id },
        data: { reminderSentFor: startDate },
      });
    }
  }

  return summary;
}
