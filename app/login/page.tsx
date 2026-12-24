import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { isInviteToken } from "@/lib/trips/invites";
import { AuthForm } from "@/app/components/auth/AuthForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string | string[] }>;
}) {
  const { invite } = await searchParams;
  const token = isInviteToken(invite) ? invite : undefined;
  if (await getCurrentUser()) redirect(token ? `/join/${token}` : "/");
  return <AuthForm mode="login" invite={token} />;
}
