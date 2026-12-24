"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Participant, Trip } from "@/app/types/trips";
import { BottomSheet } from "@/app/components/ui/bottom-sheet";

const LINK_COPIED_MS = 3000;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: Trip;
  // Ready-made link, created when the owner opens the sheet; null while it is being created.
  inviteUrl: string | null;
  onRevokeInvites: () => void;
  onRemoveMember: (member: Participant) => void;
  onLeave: () => void;
}

const displayName = (p: Participant) => p.name || p.email;

export function ParticipantsSheet({
  open,
  onOpenChange,
  trip,
  inviteUrl,
  onRevokeInvites,
  onRemoveMember,
  onLeave,
}: Props) {
  const t = useTranslations("participants");
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    if (!linkCopied) return;
    const timer = setTimeout(() => setLinkCopied(false), LINK_COPIED_MS);
    return () => clearTimeout(timer);
  }, [linkCopied]);

  // navigator.share needs the tap's user activation, which iOS drops after any await:
  // it is called synchronously here, with a link created beforehand.
  const sendLink = () => {
    if (!inviteUrl) return;
    const copy = () =>
      navigator.clipboard
        .writeText(inviteUrl)
        .then(() => setLinkCopied(true))
        .catch(() => {});
    if (typeof navigator.share !== "function") {
      copy();
      return;
    }
    navigator
      .share({ title: t("shareTitle", { name: trip.name }), url: inviteUrl })
      .catch((error: unknown) => {
        // The user closing the share sheet is not a failure.
        if (error instanceof DOMException && error.name === "AbortError") return;
        copy();
      });
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t("title")}>
      <ul className="mb-4 divide-y divide-border">
        <li className="flex items-center gap-2 py-3">
          <span className="min-w-0 flex-1 truncate text-base text-foreground">
            {displayName(trip.owner)}
          </span>
          <span className="shrink-0 text-sm text-muted-foreground">{t("owner")}</span>
        </li>
        {trip.members.map((member) => (
          <li key={member.id} className="flex items-center gap-2 py-3">
            <span className="min-w-0 flex-1 truncate text-base text-foreground">
              {displayName(member)}
            </span>
            {trip.isOwner && (
              <button
                type="button"
                onClick={() => onRemoveMember(member)}
                className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 active:bg-destructive/10"
              >
                {t("remove")}
              </button>
            )}
          </li>
        ))}
      </ul>

      {trip.isOwner ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={sendLink}
            disabled={!inviteUrl}
            className="w-full rounded-xl bg-blue-600 py-3 text-base font-medium text-white transition-colors hover:bg-blue-700 active:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-900"
          >
            {linkCopied ? t("linkCopied") : t("sendLink")}
          </button>
          <button
            type="button"
            onClick={onRevokeInvites}
            className="w-full rounded-xl border border-input py-3 text-base font-medium text-foreground/80 transition-colors active:bg-muted"
          >
            {t("disableLinks")}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onLeave}
          className="w-full rounded-xl border border-input py-3 text-base font-medium text-destructive transition-colors active:bg-destructive/10"
        >
          {t("leave")}
        </button>
      )}
    </BottomSheet>
  );
}
