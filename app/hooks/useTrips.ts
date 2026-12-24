"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trip } from "@/app/types/trips";
import { fetchJson } from "@/lib/fetch-json";
import {
  usePendingDeletion,
  withoutDeletion,
} from "@/app/hooks/useDeferredDeletion";

export const TRIPS_KEY = ["trips"] as const;

export function useTrips(options: { refetchInterval?: number } = {}) {
  // Filtered here rather than in the cache, so a refetch during the undo window cannot bring it back.
  const pendingDeletion = usePendingDeletion();
  const select = useCallback(
    (data: Trip[]) => {
      const trips = data.map((t) => ({ ...t, items: t.items ?? [] }));
      return pendingDeletion ? withoutDeletion(trips, pendingDeletion) : trips;
    },
    [pendingDeletion],
  );

  return useQuery<Trip[]>({
    queryKey: TRIPS_KEY,
    queryFn: () => fetchJson<Trip[]>("/api/trips"),
    select,
    ...options,
  });
}
