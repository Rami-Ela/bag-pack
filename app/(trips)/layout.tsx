import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { TripsShell } from "@/app/components/trips/TripsShell";

// Runs on full page loads only; trip data always goes through route handlers, which check the session.
export default async function TripsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await getCurrentUser())) redirect("/login");
  return <TripsShell>{children}</TripsShell>;
}
