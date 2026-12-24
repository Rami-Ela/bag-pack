import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUserId } from "@/lib/auth/session";
import { GET } from "@/app/api/categories/route";
import { addMember, createCategory, createTrip, createUser } from "../helpers/factories";
import { jsonRequest } from "../helpers/http";

vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: vi.fn(),
  getCurrentUser: vi.fn(),
  createSession: vi.fn(),
  deleteSession: vi.fn(),
}));
const actAs = (id: string | null) => vi.mocked(getCurrentUserId).mockResolvedValue(id);

describe("GET /api/categories", () => {
  let ownerId: string;
  let memberId: string;
  let strangerId: string;
  let tripId: string;

  beforeEach(async () => {
    ownerId = (await createUser({ email: "a@example.com" })).id;
    memberId = (await createUser({ email: "b@example.com" })).id;
    strangerId = (await createUser({ email: "c@example.com" })).id;
    tripId = (await createTrip(ownerId)).id;
    await addMember(tripId, memberId);
    await createCategory(ownerId, "Clothes");
    await createCategory(memberId, "Mine");
  });

  const names = async (res: Response) =>
    ((await res.json()) as { name: string }[]).map((c) => c.name);

  it("returns the trip owner's categories to a member", async () => {
    actAs(memberId);
    const res = await GET(jsonRequest(`/api/categories?tripId=${tripId}`, "GET"));
    expect(res.status).toBe(200);
    expect(await names(res)).toEqual(["Clothes"]);
  });

  it("answers 404 to a stranger asking for a trip's categories", async () => {
    actAs(strangerId);
    const res = await GET(jsonRequest(`/api/categories?tripId=${tripId}`, "GET"));
    expect(res.status).toBe(404);
  });

  it("returns the caller's own categories without tripId", async () => {
    actAs(memberId);
    const res = await GET(jsonRequest("/api/categories", "GET"));
    expect(res.status).toBe(200);
    expect(await names(res)).toEqual(["Mine"]);
  });
});
