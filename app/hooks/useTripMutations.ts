"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Item, Trip } from "@/app/types/trips";
import { TRIPS_KEY } from "@/app/hooks/useTrips";
import { tripPath } from "@/lib/trips/paths";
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
    mutationFn: (vars: CreateTripVars) =>
      fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(vars),
      }).then((r) => {
        // The trip id becomes a URL: an error body must not be taken for a trip.
        if (!r.ok) throw new Error(`POST trip failed with ${r.status}`);
        return r.json() as Promise<Trip>;
      }),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: TRIPS_KEY });
      const prev = queryClient.getQueryData<Trip[]>(TRIPS_KEY);
      const tempId = `temp-${Date.now()}`;
      const tempTrip: Trip = { id: tempId, ...vars, items: [] };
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
      fetch(`/api/trips/${vars.tripId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: vars.name,
          quantity: vars.quantity,
          categoryId: vars.categoryId,
        }),
      }).then((r) => r.json()),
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
                },
              ],
            }
          : t,
      ),
    ),
  });

  const togglePackedMutation = useMutation({
    mutationFn: (vars: { tripId: string; item: Item }) =>
      fetch(`/api/trips/${vars.tripId}/items/${vars.item.id}/packed`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packed: !vars.item.packed }),
      }),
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
      fetch(`/api/trips/${vars.tripId}/items/${vars.item.id}/brought-back`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ broughtBack: !vars.item.broughtBack }),
      }),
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
      fetch(`/api/trips/${vars.tripId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: vars.startDate,
          endDate: vars.endDate,
        }),
      }).then((r) => {
        if (!r.ok) throw new Error(`PATCH trip failed with ${r.status}`);
        return r.json();
      }),
    ...optimistic(TRIPS_KEY, (trips, { tripId, startDate, endDate }) =>
      trips.map((t) => (t.id === tripId ? { ...t, startDate, endDate } : t)),
    ),
  });

  const deleteTripMutation = useMutation({
    mutationFn: (trip: Trip) =>
      fetch(`/api/trips/${trip.id}`, { method: "DELETE" }),
    ...optimistic(TRIPS_KEY, (trips, trip: Trip) =>
      trips.filter((t) => t.id !== trip.id),
    ),
  });

  const deleteItemMutation = useMutation({
    mutationFn: (vars: { tripId: string; item: Item }) =>
      fetch(`/api/trips/${vars.tripId}/items/${vars.item.id}`, {
        method: "DELETE",
      }),
    ...optimistic(TRIPS_KEY, (trips, { tripId, item }) =>
      trips.map((t) =>
        t.id === tripId
          ? { ...t, items: t.items.filter((i) => i.id !== item.id) }
          : t,
      ),
    ),
  });

  const updateQuantityMutation = useMutation({
    mutationFn: (vars: { tripId: string; item: Item; quantity: number }) =>
      fetch(`/api/trips/${vars.tripId}/items/${vars.item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: vars.quantity }),
      }).then((r) => r.json()),
    ...optimistic(TRIPS_KEY, (trips, { tripId, item, quantity }) =>
      trips.map((t) =>
        t.id === tripId
          ? {
              ...t,
              items: t.items.map((i) =>
                i.id === item.id ? { ...i, quantity } : i,
              ),
            }
          : t,
      ),
    ),
  });

  return {
    createTripMutation,
    addItemMutation,
    togglePackedMutation,
    toggleBroughtBackMutation,
    updateTripDatesMutation,
    deleteTripMutation,
    deleteItemMutation,
    updateQuantityMutation,
  };
}
