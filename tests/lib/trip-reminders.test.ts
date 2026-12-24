import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { reminderTargets, sendTripReminders } from "@/lib/notifications/trip-reminders";
import { sendPush } from "@/lib/notifications/web-push";
import { addMember, createTrip, createUser } from "../helpers/factories";

vi.mock("@/lib/notifications/web-push", () => ({ sendPush: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

// Noon in Paris on 2027-03-09: the reminder targets trips starting 2027-03-10.
const NOW = new Date("2027-03-09T11:00:00.000Z");
const TOMORROW = new Date("2027-03-10T00:00:00.000Z");

function subscribe(userId: string, endpoint: string) {
  return prisma.pushSubscription.create({
    data: { userId, endpoint, p256dh: "p", auth: "a" },
  });
}

const sentEndpoints = () =>
  vi.mocked(sendPush).mock.calls.map(([target]) => target.endpoint).sort();

describe("trip reminders to every participant", () => {
  let ownerId: string;
  let memberId: string;
  let tripId: string;

  beforeEach(async () => {
    vi.mocked(sendPush).mockReset().mockResolvedValue("sent");
    ownerId = (await createUser({ email: "a@example.com" })).id;
    memberId = (await createUser({ email: "b@example.com" })).id;
    tripId = (await createTrip(ownerId, { startDate: TOMORROW })).id;
    await addMember(tripId, memberId);
  });

  const reminderSentFor = async () =>
    (await prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).reminderSentFor;

  it("pushes to the owner's and the member's devices and marks the trip", async () => {
    await subscribe(ownerId, "https://push.example/owner");
    await subscribe(memberId, "https://push.example/member");

    const summary = await sendTripReminders(NOW);

    expect(sentEndpoints()).toEqual(["https://push.example/member", "https://push.example/owner"]);
    expect(summary).toMatchObject({ trips: 1, sent: 2 });
    expect(await reminderSentFor()).toEqual(TOMORROW);
  });

  it("still reminds a member when the owner has no device", async () => {
    await subscribe(memberId, "https://push.example/member");

    await sendTripReminders(NOW);

    expect(sentEndpoints()).toEqual(["https://push.example/member"]);
    expect(await reminderSentFor()).toEqual(TOMORROW);
  });

  it("pushes once to a device listed for both the owner and a member", () => {
    // endpoint is unique in the database; reminderTargets still guards the merge.
    const device = { endpoint: "https://push.example/shared", p256dh: "p", auth: "a" };
    const other = { endpoint: "https://push.example/other", p256dh: "p", auth: "a" };

    const targets = reminderTargets({
      user: { pushSubscriptions: [device] },
      members: [{ user: { pushSubscriptions: [device, other] } }],
    });

    expect(targets.map((t) => t.endpoint)).toEqual([device.endpoint, other.endpoint]);
  });

  it("does not resend once the trip is marked", async () => {
    await subscribe(memberId, "https://push.example/member");
    await sendTripReminders(NOW);
    vi.mocked(sendPush).mockClear();

    await sendTripReminders(NOW);

    expect(sendPush).not.toHaveBeenCalled();
  });
});
