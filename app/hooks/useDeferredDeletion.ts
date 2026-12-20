"use client";

import { useSyncExternalStore } from "react";
import { QueryClient, useQueryClient } from "@tanstack/react-query";
import { Item, Trip } from "@/app/types/trips";
import { TRIPS_KEY } from "@/app/hooks/useTrips";
import { notifyError } from "@/app/hooks/useErrorNotice";

// A deletion is only hidden at first, and sent to the server once the undo window is over:
// undoing then just means not sending it, with the item's state left untouched.
export type PendingDeletion =
  | { kind: "trip"; trip: Trip }
  | { kind: "item"; tripId: string; item: Item };

const UNDO_WINDOW_MS = 5000;

type Scheduled = {
  deletion: PendingDeletion;
  timer: ReturnType<typeof setTimeout>;
  queryClient: QueryClient;
};

let scheduled: Scheduled | null = null;
let pending: PendingDeletion | null = null;
const listeners = new Set<() => void>();

function setPending(next: PendingDeletion | null) {
  pending = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function deleteUrl(deletion: PendingDeletion) {
  return deletion.kind === "trip"
    ? `/api/trips/${deletion.trip.id}`
    : `/api/trips/${deletion.tripId}/items/${deletion.item.id}`;
}

export function withoutDeletion(
  trips: Trip[],
  deletion: PendingDeletion,
): Trip[] {
  if (deletion.kind === "trip") {
    return trips.filter((t) => t.id !== deletion.trip.id);
  }
  return trips.map((t) =>
    t.id === deletion.tripId
      ? { ...t, items: t.items.filter((i) => i.id !== deletion.item.id) }
      : t,
  );
}

async function send({ deletion, queryClient }: Scheduled) {
  try {
    // keepalive lets the request outlive the page when the app is closed during the window.
    const res = await fetch(deleteUrl(deletion), {
      method: "DELETE",
      keepalive: true,
    });
    if (!res.ok) throw new Error(`DELETE failed with ${res.status}`);
    // Out of the cache before it stops being hidden, so it never flashes back.
    queryClient.setQueryData<Trip[]>(TRIPS_KEY, (old) =>
      old ? withoutDeletion(old, deletion) : old,
    );
  } catch {
    // The deletion did not happen: the item shows up again, and the toast says why.
    notifyError("deleteFailed");
  } finally {
    if (pending === deletion) setPending(null);
    queryClient.invalidateQueries({ queryKey: TRIPS_KEY });
  }
}

function flush() {
  if (!scheduled) return;
  const current = scheduled;
  scheduled = null;
  clearTimeout(current.timer);
  void send(current);
}

function schedule(deletion: PendingDeletion, queryClient: QueryClient) {
  // One undo at a time: the previous deletion is sent right away.
  flush();
  scheduled = {
    deletion,
    queryClient,
    timer: setTimeout(flush, UNDO_WINDOW_MS),
  };
  setPending(deletion);
}

export function undoDeletion() {
  if (!scheduled) return;
  clearTimeout(scheduled.timer);
  scheduled = null;
  setPending(null);
}

if (typeof window !== "undefined") {
  // A deletion the user did not undo must not be lost when the app goes to the background.
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
}

export function usePendingDeletion() {
  return useSyncExternalStore(
    subscribe,
    () => pending,
    () => null,
  );
}

export function useDeferredDeletion() {
  const queryClient = useQueryClient();
  return {
    deleteTrip: (trip: Trip) => schedule({ kind: "trip", trip }, queryClient),
    deleteItem: (tripId: string, item: Item) =>
      schedule({ kind: "item", tripId, item }, queryClient),
  };
}
