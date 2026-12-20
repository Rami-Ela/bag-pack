"use client";

import { useQuery } from "@tanstack/react-query";
import { Trip } from "@/app/types/trips";
import { fetchJson } from "@/lib/fetch-json";

export const TRIPS_KEY = ["trips"] as const;

export function useTrips() {
  return useQuery<Trip[]>({
    queryKey: TRIPS_KEY,
    queryFn: () => fetchJson<Trip[]>("/api/trips"),
    select: (data) => data.map((t) => ({ ...t, items: t.items ?? [] })),
  });
}
