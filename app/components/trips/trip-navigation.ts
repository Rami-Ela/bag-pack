"use client";

import { useRouter } from "next/navigation";

// Going back must pop the history entry pushed when the trip was opened from the list:
// pushing "/" instead would make the system back button return to the trip.
// A trip reached by a reload or a notification has no such entry, so "/" replaces it.
let openedFromList = false;

export function markOpenedFromList() {
  openedFromList = true;
}

export function useBackToList() {
  const router = useRouter();
  return () => {
    if (openedFromList) {
      openedFromList = false;
      router.back();
    } else {
      router.replace("/");
    }
  };
}

// A new trip is shown under a temporary id until the server answers. The page at the
// temporary URL keeps showing the saved trip while the router moves to its real URL.
const savedTripIds = new Map<string, string>();

export function rememberSavedTrip(tempId: string, tripId: string) {
  savedTripIds.set(tempId, tripId);
}

export function resolveTripId(tripId: string): string {
  return savedTripIds.get(tripId) ?? tripId;
}
