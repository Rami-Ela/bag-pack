"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Category } from "@/app/types/trips";
import { useTrips } from "@/app/hooks/useTrips";
import { useTripMutations } from "@/app/hooks/useTripMutations";
import { TripDetail } from "@/app/components/trips/TripDetail";
import {
  resolveTripId,
  useBackToList,
} from "@/app/components/trips/trip-navigation";
import { fetchJson } from "@/lib/fetch-json";

export function TripView({ tripId }: { tripId: string }) {
  const router = useRouter();
  const backToList = useBackToList();
  const { data: trips, isSuccess } = useTrips();
  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["categories"],
    queryFn: () => fetchJson<Category[]>("/api/categories"),
  });
  const {
    addItemMutation,
    togglePackedMutation,
    toggleBroughtBackMutation,
    updateTripDatesMutation,
    deleteItemMutation,
    updateQuantityMutation,
  } = useTripMutations();

  const id = resolveTripId(tripId);
  const trip = trips?.find((t) => t.id === id);

  // Deleted trip, failed creation or stale link: back to the list rather than a blank screen.
  const isMissing = isSuccess && !trip;
  useEffect(() => {
    if (isMissing) router.replace("/");
  }, [isMissing, router]);

  if (!trip) return null;

  return (
    <TripDetail
      trip={trip}
      categories={categories}
      onBack={backToList}
      onAddItem={({ name, quantity, categoryId }) =>
        addItemMutation.mutate({ tripId: trip.id, name, quantity, categoryId })
      }
      addItemPending={addItemMutation.isPending}
      onTogglePacked={(item) =>
        togglePackedMutation.mutate({ tripId: trip.id, item })
      }
      onToggleBroughtBack={(item) =>
        toggleBroughtBackMutation.mutate({ tripId: trip.id, item })
      }
      onDeleteItem={(item) =>
        deleteItemMutation.mutate({ tripId: trip.id, item })
      }
      onUpdateQuantity={(item, quantity) =>
        updateQuantityMutation.mutate({ tripId: trip.id, item, quantity })
      }
      onUpdateDates={(dates) =>
        updateTripDatesMutation.mutate({ tripId: trip.id, ...dates })
      }
    />
  );
}
