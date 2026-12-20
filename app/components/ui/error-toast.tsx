"use client";

import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { dismissErrorNotice, useErrorNotice } from "@/app/hooks/useErrorNotice";

// At the top: the bottom of the screen already holds the undo toast, the add form
// and the "New trip" button.
export function ErrorToast() {
  const t = useTranslations("errors");
  const notice = useErrorNotice();

  if (!notice) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <div
        role="alert"
        key={notice.id}
        className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl bg-red-600 py-2 pl-4 pr-2 text-white shadow-lg animate-in fade-in slide-in-from-top-4 duration-200 motion-reduce:animate-none"
      >
        <p className="min-w-0 flex-1 text-sm">{t(notice.key)}</p>
        <button
          onClick={dismissErrorNotice}
          aria-label={t("dismiss")}
          className="shrink-0 rounded-lg p-2 active:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
