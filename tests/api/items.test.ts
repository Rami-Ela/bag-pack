import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { POST } from "@/app/api/trips/[tripId]/items/route";
import { DELETE, PATCH } from "@/app/api/trips/[tripId]/items/[itemId]/route";
import { PATCH as PATCH_PACKED } from "@/app/api/trips/[tripId]/items/[itemId]/packed/route";
import { PATCH as PATCH_BROUGHT_BACK } from "@/app/api/trips/[tripId]/items/[itemId]/brought-back/route";
import {
  addMember,
  createCategory,
  createItem,
  createTrip,
  createUser,
} from "../helpers/factories";
import { jsonRequest, params } from "../helpers/http";

vi.mock("@/lib/auth/session", () => ({
  getCurrentUserId: vi.fn(),
  getCurrentUser: vi.fn(),
  createSession: vi.fn(),
  deleteSession: vi.fn(),
}));
const actAs = (id: string | null) => vi.mocked(getCurrentUserId).mockResolvedValue(id);

describe("item routes on a shared trip", () => {
  let ownerId: string;
  let memberId: string;
  let strangerId: string;
  let tripId: string;
  let itemId: string;
  let ownerCategoryId: string;
  let memberCategoryId: string;

  const itemUrl = () => `/api/trips/${tripId}/items/${itemId}`;
  const itemParams = () => params({ tripId, itemId });

  beforeEach(async () => {
    ownerId = (await createUser({ email: "a@example.com" })).id;
    memberId = (await createUser({ email: "b@example.com" })).id;
    strangerId = (await createUser({ email: "c@example.com" })).id;
    tripId = (await createTrip(ownerId)).id;
    await addMember(tripId, memberId);
    itemId = (await createItem(tripId, { name: "Towel" })).id;
    ownerCategoryId = (await createCategory(ownerId, "Clothes")).id;
    memberCategoryId = (await createCategory(memberId, "Mine")).id;
  });

  describe("as a stranger", () => {
    beforeEach(() => actAs(strangerId));

    it("cannot add an item", async () => {
      const res = await POST(jsonRequest(`/api/trips/${tripId}/items`, "POST", { name: "Hat" }), params({ tripId }));
      expect(res.status).toBe(404);
      expect(await prisma.packingListItem.count()).toBe(1);
    });

    it("cannot edit an item", async () => {
      const res = await PATCH(jsonRequest(itemUrl(), "PATCH", { name: "Hacked" }), itemParams());
      expect(res.status).toBe(404);
    });

    it("cannot toggle packed", async () => {
      const res = await PATCH_PACKED(jsonRequest(`${itemUrl()}/packed`, "PATCH", { packed: true }), itemParams());
      expect(res.status).toBe(404);
    });

    it("cannot toggle brought back", async () => {
      const res = await PATCH_BROUGHT_BACK(
        jsonRequest(`${itemUrl()}/brought-back`, "PATCH", { broughtBack: true }),
        itemParams(),
      );
      expect(res.status).toBe(404);
    });

    it("cannot delete an item", async () => {
      const res = await DELETE(jsonRequest(itemUrl(), "DELETE"), itemParams());
      expect(res.status).toBe(404);
      expect(await prisma.packingListItem.count()).toBe(1);
    });
  });

  describe("as a member", () => {
    beforeEach(() => actAs(memberId));

    it("adds, edits, toggles and deletes an item", async () => {
      const created = await POST(
        jsonRequest(`/api/trips/${tripId}/items`, "POST", { name: "Hat" }),
        params({ tripId }),
      );
      expect(created.status).toBe(201);
      itemId = (await created.json()).id;

      const edited = await PATCH(
        jsonRequest(itemUrl(), "PATCH", { name: "Sun hat", categoryId: ownerCategoryId }),
        itemParams(),
      );
      expect(edited.status).toBe(200);
      expect(await prisma.packingListItem.findUniqueOrThrow({ where: { id: itemId } })).toMatchObject({
        name: "Sun hat",
        categoryId: ownerCategoryId,
      });

      const packed = await PATCH_PACKED(jsonRequest(`${itemUrl()}/packed`, "PATCH", { packed: true }), itemParams());
      expect(packed.status).toBe(200);
      const back = await PATCH_BROUGHT_BACK(
        jsonRequest(`${itemUrl()}/brought-back`, "PATCH", { broughtBack: true }),
        itemParams(),
      );
      expect(back.status).toBe(200);
      expect(await prisma.packingListItem.findUniqueOrThrow({ where: { id: itemId } })).toMatchObject({
        packed: true,
        broughtBack: true,
      });

      const deleted = await DELETE(jsonRequest(itemUrl(), "DELETE"), itemParams());
      expect(deleted.status).toBe(204);
      expect(await prisma.packingListItem.count({ where: { id: itemId } })).toBe(0);
    });

    it("creates an item in one of the owner's categories", async () => {
      const res = await POST(
        jsonRequest(`/api/trips/${tripId}/items`, "POST", { name: "Shirt", categoryId: ownerCategoryId }),
        params({ tripId }),
      );
      expect(res.status).toBe(201);
      expect((await res.json()).category).toEqual({ id: ownerCategoryId, name: "Clothes" });
    });

    it("cannot create an item in their own category", async () => {
      const res = await POST(
        jsonRequest(`/api/trips/${tripId}/items`, "POST", { name: "Shirt", categoryId: memberCategoryId }),
        params({ tripId }),
      );
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Category not found" });
    });

    it("cannot move an item to their own category", async () => {
      const res = await PATCH(jsonRequest(itemUrl(), "PATCH", { categoryId: memberCategoryId }), itemParams());
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Category not found" });
    });
  });

  it("still validates the body before checking access", async () => {
    actAs(strangerId);
    const res = await PATCH(jsonRequest(itemUrl(), "PATCH", { quantity: 0 }), itemParams());
    expect(res.status).toBe(400);
  });
});
