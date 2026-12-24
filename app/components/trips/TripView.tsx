"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Category } from "@/app/types/trips";
import { useTrips } from "@/app/hooks/useTrips";
import { useTripMutations } from "@/app/hooks/useTripMutations";
import { useDeferredDeletion } from "@/app/hooks/useDeferredDeletion";
import { TripDetail } from "@/app/components/trips/TripDetail";
import { ParticipantsSheet } from "@/app/components/trips/ParticipantsSheet";
import {
  resolveTripId,
  useBackToList,
} from "@/app/components/trips/trip-navigation";
import { fetchJson } from "@/lib/fetch-json";

// Shared trips: members see each other's changes by polling while the trip is open
// (no websockets on Vercel). React Query pauses it in background tabs and also refetches
// when the window regains focus.
const TRIP_SYNC_INTERVAL_MS = 10_000;

export function TripView({ tripId }: { tripId: string }) {
  const router = useRouter();
  const backToList = useBackToList();
  const { data: trips, isSuccess } = useTrips({
    refetchInterval: TRIP_SYNC_INTERVAL_MS,
  });
  const id = resolveTripId(tripId);
  // The trip owner's categories, for the owner and members alike.
  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["categories", id],
    queryFn: () =>
      fetchJson<Category[]>(`/api/categories?tripId=${encodeURIComponent(id)}`),
    // A trip being created has no server id yet.
    enabled: !id.startsWith("temp-"),
  });
  const {
    addItemMutation,
    togglePackedMutation,
    toggleBroughtBackMutation,
    updateTripDatesMutation,
    updateItemMutation,
    createInviteMutation,
    revokeInvitesMutation,
    removeMemberMutation,
    leaveTripMutation,
  } = useTripMutations();
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const { deleteTrip, deleteItem } = useDeferredDeletion();

  const trip = trips?.find((t) => t.id === id);

  // Deleted trip, failed creation or stale link: back to the list rather than a blank screen.
  const isMissing = isSuccess && !trip;
  useEffect(() => {
    if (isMissing) router.replace("/");
  }, [isMissing, router]);

  if (!trip) return null;

  // The link is created when the owner opens the sheet, so the share button can call
  // navigator.share synchronously within the tap (iOS drops the activation after an await).
  const invite = createInviteMutation;
  const inviteUrl =
    invite.isSuccess && invite.variables === trip.id
      ? new URL(invite.data.path, window.location.origin).toString()
      : null;

  const openParticipants = () => {
    setParticipantsOpen(true);
    if (trip.isOwner) invite.mutate(trip.id);
  };

  return (
    <>
      <TripDetail
        trip={trip}
        categories={categories}
        onBack={backToList}
        onAddItem={({ name, quantity, categoryId }) =>
          addItemMutation.mutate({
            tripId: trip.id,
            name,
            quantity,
            categoryId,
          })
        }
        addItemPending={addItemMutation.isPending}
        onTogglePacked={(item) =>
          togglePackedMutation.mutate({ tripId: trip.id, item })
        }
        onToggleBroughtBack={(item) =>
          toggleBroughtBackMutation.mutate({ tripId: trip.id, item })
        }
        onDeleteItem={(item) => deleteItem(trip.id, item)}
        onDeleteTrip={() => {
          // Leave through history first, so the system back button does not return to the deleted trip.
          backToList();
          deleteTrip(trip);
        }}
        onUpdateItem={(item, patch) =>
          updateItemMutation.mutate({ tripId: trip.id, itemId: item.id, patch })
        }
        onUpdateDates={(dates) =>
          updateTripDatesMutation.mutate({ tripId: trip.id, ...dates })
        }
        onOpenParticipants={openParticipants}
      />
      <ParticipantsSheet
        open={participantsOpen}
        onOpenChange={setParticipantsOpen}
        trip={trip}
        inviteUrl={inviteUrl}
        onRevokeInvites={() => {
          // The link shown is revoked too: prepare a fresh one so "send" never shares a dead link.
          invite.reset();
          revokeInvitesMutation.mutate(trip.id, {
            onSuccess: () => invite.mutate(trip.id),
          });
        }}
        onRemoveMember={(member) =>
          removeMemberMutation.mutate({ tripId: trip.id, userId: member.id })
        }
        onLeave={() => {
          setParticipantsOpen(false);
          backToList();
          leaveTripMutation.mutate(trip.id);
        }}
      />
    </>
  );
}
