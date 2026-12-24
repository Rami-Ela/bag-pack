import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getTripAccess } from "@/lib/trips/access";
import { findValidInvite } from "@/lib/trips/invites";
import { tripPath } from "@/lib/trips/paths";
import { JoinTripView } from "@/app/components/trips/JoinTripView";

// Public page (see proxy.ts): it shows the trip and the owner's name, never their email,
// since anyone holding the link can read it. Joining is a POST from the client, never a GET.
export default async function JoinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [invite, user] = await Promise.all([findValidInvite(token), getCurrentUser()]);

  if (!invite) return <JoinTripView state="invalid" />;

  // The owner or an existing member goes straight to the trip.
  if (user && (await getTripAccess(invite.tripId, user.id)))
    redirect(tripPath(invite.tripId));

  return (
    <JoinTripView
      state="valid"
      token={token}
      tripName={invite.tripName}
      ownerName={invite.ownerName}
      loggedIn={!!user}
    />
  );
}
