"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TRIPS_KEY } from "@/app/hooks/useTrips";
import { sendJson } from "@/lib/fetch-json";
import { tripPath } from "@/lib/trips/paths";

type Props =
  | { state: "invalid" }
  | {
      state: "valid";
      token: string;
      tripName: string;
      ownerName: string | null;
      loggedIn: boolean;
    };

const PRIMARY_CLASS =
  "block w-full py-3 text-center bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-900 text-white text-sm font-medium rounded-lg transition-colors";
const SECONDARY_CLASS =
  "block w-full py-3 text-center text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline";

export function JoinTripView(props: Props) {
  const t = useTranslations("join");

  return (
    <div className="min-h-dvh bg-canvas flex items-center justify-center p-4 pt-[max(1.5rem,env(safe-area-inset-top))] md:pt-4">
      <div className="w-full max-w-sm bg-card rounded-xl shadow-sm p-6 space-y-3">
        {props.state === "invalid" ? (
          <>
            <h1 className="text-xl font-bold text-foreground">{t("invalidTitle")}</h1>
            <p className="text-sm text-muted-foreground">{t("invalidBody")}</p>
            <Link href="/" className={SECONDARY_CLASS}>
              {t("backHome")}
            </Link>
          </>
        ) : (
          <ValidInvite {...props} />
        )}
      </div>
    </div>
  );
}

function ValidInvite({
  token,
  tripName,
  ownerName,
  loggedIn,
}: Extract<Props, { state: "valid" }>) {
  const t = useTranslations("join");
  const router = useRouter();
  const queryClient = useQueryClient();
  const join = useMutation({
    mutationFn: () =>
      sendJson<{ tripId: string }>(`/api/invites/${token}`, "POST"),
    onSuccess: ({ tripId }) => {
      // Removed, not invalidated: a stale cached list without this trip would still count as
      // loaded, and the trip page would bounce back to the list before the refetch.
      queryClient.removeQueries({ queryKey: TRIPS_KEY });
      router.replace(tripPath(tripId));
    },
  });

  return (
    <>
      <h1 className="text-xl font-bold text-foreground">
        {t("title", { name: tripName })}
      </h1>
      <p className="text-sm text-muted-foreground">
        {ownerName ? t("sharedBy", { name: ownerName }) : t("sharedNoName")}
      </p>

      {loggedIn ? (
        <>
          {join.isError && (
            <p className="text-sm text-destructive">{t("joinError")}</p>
          )}
          <button
            type="button"
            onClick={() => join.mutate()}
            disabled={join.isPending || join.isSuccess}
            className={PRIMARY_CLASS}
          >
            {t("joinButton")}
          </button>
        </>
      ) : (
        <>
          <Link href={`/signup?invite=${token}`} className={PRIMARY_CLASS}>
            {t("createAccount")}
          </Link>
          <Link href={`/login?invite=${token}`} className={SECONDARY_CLASS}>
            {t("haveAccount")}
          </Link>
        </>
      )}
    </>
  );
}
