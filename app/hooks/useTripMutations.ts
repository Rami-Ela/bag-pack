"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Category, Item, ItemPatch, Trip } from "@/app/types/trips";
import { TRIPS_KEY } from "@/app/hooks/useTrips";
import { tripPath } from "@/lib/trips/paths";
import { sendJson } from "@/lib/fetch-json";
import {
  markOpenedFromList,
  rememberSavedTrip,
} from "@/app/components/trips/trip-navigation";

export type CreateTripVars = {
  name: string;
  destination: string | null;
  templateId: string | null;
  startDate: string | null;
  endDate: string | null;
};

// Leaving a trip that disappears (deleted, failed creation) is handled by TripView.
// Deletions go through useDeferredDeletion, which leaves time to undo them.
export function useTripMutations() {
  const queryClient = useQueryClient();
  const router = useRouter();

  function optimistic<V>(
    queryKey: readonly unknown[],
    updater: (trips: Trip[], vars: V) => Trip[],
  ) {
    return {
      onMutate: async (vars: V) => {
        await queryClient.cancelQueries({ queryKey });
        const prev = queryClient.getQueryData<Trip[]>(queryKey);
        queryClient.setQueryData<Trip[]>(queryKey, (old = []) =>
          updater(old, vars),
        );
        return { prev };
      },
      onError: (_e: unknown, _v: V, ctx?: { prev?: Trip[] }) => {
        queryClient.setQueryData(queryKey, ctx?.prev);
      },
      onSettled: () => queryClient.invalidateQueries({ queryKey }),
    };
  }

  const createTripMutation = useMutation({
    // The trip id becomes a URL: sendJson never takes an error body for a trip.
    mutationFn: (vars: CreateTripVars) =>
      sendJson<Trip>("/api/trips", "POST", vars),
    meta: { errorNotice: "createTrip" },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: TRIPS_KEY });
      const prev = queryClient.getQueryData<Trip[]>(TRIPS_KEY);
      const tempId = `temp-${Date.now()}`;
      // The placeholder owner is never displayed: the participants sheet needs a saved trip.
      const tempTrip: Trip = {
        id: tempId,
        ...vars,
        items: [],
        isOwner: true,
        owner: { id: "", name: null, email: "" },
        members: [],
      };
      queryClient.setQueryData<Trip[]>(TRIPS_KEY, (old = []) => [
        tempTrip,
        ...old,
      ]);
      markOpenedFromList();
      router.push(tripPath(tempId));
      return { prev, tempId };
    },
    onSuccess: (trip, _vars, ctx) => {
      if (!ctx) return;
      // Before the cache swap, so the temporary page never sees its trip missing.
      rememberSavedTrip(ctx.tempId, trip.id);
      queryClient.setQueryData<Trip[]>(TRIPS_KEY, (old = []) =>
        old.map((t) => (t.id === ctx.tempId ? trip : t)),
      );
      // The user may have gone back to the list meanwhile.
      if (window.location.pathname === tripPath(ctx.tempId)) {
        router.replace(tripPath(trip.id));
      }
    },
    onError: (_err, _vars, ctx) => {
      queryClient.setQueryData(TRIPS_KEY, ctx?.prev);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: TRIPS_KEY }),
  });

  const addItemMutation = useMutation({
    mutationFn: (vars: {
      tripId: string;
      name: string;
      quantity: number;
      categoryId: string | null;
    }) =>
      sendJson(`/api/trips/${vars.tripId}/items`, "POST", {
        name: vars.name,
        quantity: vars.quantity,
        categoryId: vars.categoryId,
      }),
    meta: { errorNotice: "addItem" },
    ...optimistic(TRIPS_KEY, (trips, vars) =>
      trips.map((t) =>
        t.id === vars.tripId
          ? {
              ...t,
              items: [
                ...t.items,
                {
                  id: `temp-${Date.now()}`,
                  name: vars.name,
                  quantity: vars.quantity,
                  packed: false,
                  broughtBack: false,
                  // Shown in its category group right away, not in "Other" until the refetch
                  category:
                    queryClient
                      .getQueryData<Category[]>(["categories", vars.tripId])
                      ?.find((c) => c.id === vars.categoryId) ?? null,
                },
              ],
            }
          : t,
      ),
    ),
  });

  const togglePackedMutation = useMutation({
    mutationFn: (vars: { tripId: string; item: Item }) =>
      sendJson(`/api/trips/${vars.tripId}/items/${vars.item.id}/packed`, "PATCH", {
        packed: !vars.item.packed,
      }),
    meta: { errorNotice: "saveChange" },
    ...optimistic(TRIPS_KEY, (trips, { tripId, item }) =>
      trips.map((t) =>
        t.id === tripId
          ? {
              ...t,
              items: t.items.map((i) =>
                i.id === item.id ? { ...i, packed: !i.packed } : i,
              ),
            }
          : t,
      ),
    ),
  });

  const toggleBroughtBackMutation = useMutation({
    mutationFn: (vars: { tripId: string; item: Item }) =>
      sendJson(
        `/api/trips/${vars.tripId}/items/${vars.item.id}/brought-back`,
        "PATCH",
        { broughtBack: !vars.item.broughtBack },
      ),
    meta: { errorNotice: "saveChange" },
    ...optimistic(TRIPS_KEY, (trips, { tripId, item }) =>
      trips.map((t) =>
        t.id === tripId
          ? {
              ...t,
              items: t.items.map((i) =>
                i.id === item.id ? { ...i, broughtBack: !i.broughtBack } : i,
              ),
            }
          : t,
      ),
    ),
  });

  const updateTripDatesMutation = useMutation({
    mutationFn: (vars: {
      tripId: string;
      startDate: string | null;
      endDate: string | null;
    }) =>
      sendJson(`/api/trips/${vars.tripId}`, "PATCH", {
        startDate: vars.startDate,
        endDate: vars.endDate,
      }),
    meta: { errorNotice: "saveChange" },
    ...optimistic(TRIPS_KEY, (trips, { tripId, startDate, endDate }) =>
      trips.map((t) => (t.id === tripId ? { ...t, startDate, endDate } : t)),
    ),
  });

  const updateItemMutation = useMutation({
    mutationFn: (vars: { tripId: string; itemId: string; patch: ItemPatch }) =>
      sendJson(`/api/trips/${vars.tripId}/items/${vars.itemId}`, "PATCH", vars.patch),
    meta: { errorNotice: "saveChange" },
    ...optimistic(TRIPS_KEY, (trips, { tripId, itemId, patch }) => {
      const { categoryId, ...fields } = patch;
      return trips.map((t) =>
        t.id === tripId
          ? {
              ...t,
              items: t.items.map((i) =>
                i.id === itemId
                  ? {
                      ...i,
                      ...fields,
                      // Moved to its new category group right away, not after the refetch
                      ...(categoryId !== undefined && {
                        category:
                          queryClient
                            .getQueryData<Category[]>(["categories", tripId])
                            ?.find((c) => c.id === categoryId) ?? null,
                      }),
                    }
                  : i,
              ),
            }
          : t,
      );
    }),
  });

  // No optimistic update: the link only exists once the server has stored its hash.
  const createInviteMutation = useMutation({
    mutationFn: (tripId: string) =>
      sendJson<{ path: string; expiresAt: string }>(
        `/api/trips/${encodeURIComponent(tripId)}/invites`,
        "POST",
      ),
  });

  const revokeInvitesMutation = useMutation({
    mutationFn: (tripId: string) =>
      sendJson(`/api/trips/${encodeURIComponent(tripId)}/invites`, "DELETE"),
    meta: { errorNotice: "saveChange" },
  });

  const removeMemberMutation = useMutation({
    mutationFn: ({ tripId, userId }: { tripId: string; userId: string }) =>
      sendJson(
        `/api/trips/${encodeURIComponent(tripId)}/members/${encodeURIComponent(userId)}`,
        "DELETE",
      ),
    meta: { errorNotice: "saveChange" },
    ...optimistic(TRIPS_KEY, (trips, { tripId, userId }) =>
      trips.map((t) =>
        t.id === tripId
          ? { ...t, members: t.members.filter((m) => m.id !== userId) }
          : t,
      ),
    ),
  });

  // The caller leaves the trip page first; the trip then drops out of the list.
  const leaveTripMutation = useMutation({
    mutationFn: (tripId: string) =>
      sendJson(`/api/trips/${encodeURIComponent(tripId)}/membership`, "DELETE"),
    meta: { errorNotice: "saveChange" },
    onSuccess: (_data, tripId) => {
      queryClient.setQueryData<Trip[]>(TRIPS_KEY, (old = []) =>
        old.filter((t) => t.id !== tripId),
      );
      return queryClient.invalidateQueries({ queryKey: TRIPS_KEY });
    },
  });

  return {
    createTripMutation,
    createInviteMutation,
    revokeInvitesMutation,
    removeMemberMutation,
    leaveTripMutation,
    addItemMutation,
    togglePackedMutation,
    toggleBroughtBackMutation,
    updateTripDatesMutation,
    updateItemMutation,
  };
}
