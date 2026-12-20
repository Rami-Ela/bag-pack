"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Template } from "@/app/types/trips";
import { useTrips } from "@/app/hooks/useTrips";
import { useTripMutations } from "@/app/hooks/useTripMutations";
import { useVisualViewportHeight } from "@/app/hooks/useVisualViewportHeight";
import { TripSidebar } from "@/app/components/trips/TripSidebar";
import { UndoDeleteToast } from "@/app/components/trips/UndoDeleteToast";
import { fetchJson } from "@/lib/fetch-json";

// On mobile the list and the open trip are separate screens, picked by the URL; from md up they sit side by side.
export function TripsShell({ children }: { children: React.ReactNode }) {
  const { tripId } = useParams<{ tripId?: string }>();
  const { data: trips, isError, refetch } = useTrips();
  const listState = trips ? "ready" : isError ? "error" : "loading";

  const { data: templates = [] } = useQuery<Template[]>({
    queryKey: ["templates"],
    queryFn: () => fetchJson<Template[]>("/api/templates"),
  });

  const { createTripMutation } = useTripMutations();
  const viewportHeight = useVisualViewportHeight();

  return (
    <div
      className="h-dvh bg-gray-100 flex overflow-hidden"
      style={viewportHeight ? { height: viewportHeight } : undefined}
    >
      <aside
        className={`
          w-full md:w-80 md:flex md:flex-col md:border-r md:border-gray-200 bg-white shrink-0
          ${tripId ? "hidden md:flex" : "flex flex-col"}
        `}
      >
        <TripSidebar
          trips={trips ?? []}
          listState={listState}
          onRetry={() => refetch()}
          templates={templates}
          selectedTripId={tripId}
          onCreateTrip={(vars) => createTripMutation.mutate(vars)}
          createTripPending={createTripMutation.isPending}
        />
      </aside>

      <main
        className={`flex-1 flex flex-col overflow-hidden ${tripId ? "flex" : "hidden md:flex"}`}
      >
        {children}
      </main>

      <UndoDeleteToast />
    </div>
  );
}
