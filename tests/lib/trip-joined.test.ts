import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { notifyOwnerOfJoin } from "@/lib/notifications/trip-joined";
import { sendPush } from "@/lib/notifications/web-push";
import { createTrip, createUser } from "../helpers/factories";

vi.mock("@/lib/notifications/web-push", () => ({ sendPush: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string, values?: Record<string, string>) =>
    `${key} ${JSON.stringify(values ?? {})}`,
}));

function subscribe(userId: string, endpoint: string) {
  return prisma.pushSubscription.create({
    data: { userId, endpoint, p256dh: "p", auth: "a" },
  });
}

describe("notifyOwnerOfJoin", () => {
  let ownerId: string;
  let tripId: string;

  beforeEach(async () => {
    vi.mocked(sendPush).mockReset().mockResolvedValue("sent");
    ownerId = (await createUser({ email: "a@example.com" })).id;
    tripId = (await createTrip(ownerId, { name: "Rome" })).id;
  });

  it("pushes the joiner's name to each of the owner's devices", async () => {
    await subscribe(ownerId, "https://push.example/phone");
    await subscribe(ownerId, "https://push.example/laptop");
    const joinerId = (await createUser({ email: "b@example.com", name: "Bob" })).id;

    await notifyOwnerOfJoin(tripId, joinerId);

    const calls = vi.mocked(sendPush).mock.calls;
    expect(calls.map(([target]) => target.endpoint).sort()).toEqual([
      "https://push.example/laptop",
      "https://push.example/phone",
    ]);
    expect(calls[0][1]).toEqual({
      title: 'tripJoined.title {"name":"Bob"}',
      body: 'tripJoined.body {"trip":"Rome"}',
      url: `/trips/${tripId}`,
      tag: `trip-joined-${tripId}-${joinerId}`,
    });
  });

  it("falls back to the joiner's email when they have no name", async () => {
    await subscribe(ownerId, "https://push.example/phone");
    const joinerId = (await createUser({ email: "b@example.com" })).id;

    await notifyOwnerOfJoin(tripId, joinerId);

    expect(vi.mocked(sendPush).mock.calls[0][1].title).toBe('tripJoined.title {"name":"b@example.com"}');
  });

  it("deletes a device the push service forgot", async () => {
    await subscribe(ownerId, "https://push.example/phone");
    vi.mocked(sendPush).mockResolvedValue("expired");
    const joinerId = (await createUser({ email: "b@example.com" })).id;

    await notifyOwnerOfJoin(tripId, joinerId);

    expect(await prisma.pushSubscription.count()).toBe(0);
  });

  it("never throws when sending fails", async () => {
    await subscribe(ownerId, "https://push.example/phone");
    vi.mocked(sendPush).mockRejectedValue(new Error("push down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const joinerId = (await createUser({ email: "b@example.com" })).id;

    await expect(notifyOwnerOfJoin(tripId, joinerId)).resolves.toBeUndefined();
  });
});
