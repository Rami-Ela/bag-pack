import { TripView } from "@/app/components/trips/TripView";

export default async function TripPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = await params;
  return <TripView tripId={tripId} />;
}
