"use client";

import { useMessages, useTranslations } from "next-intl";
import {
  undoDeletion,
  usePendingDeletion,
} from "@/app/hooks/useDeferredDeletion";

export function UndoDeleteToast() {
  const t = useTranslations("undoDelete");
  const messages = useMessages();
  const presets = (messages?.presets ?? {}) as Record<string, string>;
  const deletion = usePendingDeletion();

  if (!deletion) return null;

  const name =
    deletion.kind === "trip"
      ? deletion.trip.name
      : (presets[deletion.item.name] ?? deletion.item.name);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        role="status"
        // Keyed on the deletion so a new one replays the entry animation.
        key={deletion.kind === "trip" ? deletion.trip.id : deletion.item.id}
        className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl bg-foreground py-2 pl-4 pr-2 text-background shadow-lg animate-in fade-in slide-in-from-bottom-4 duration-200 motion-reduce:animate-none"
      >
        <p className="min-w-0 flex-1 truncate text-sm">
          {t(deletion.kind === "trip" ? "tripDeleted" : "itemDeleted", {
            name,
          })}
        </p>
        <button
          onClick={undoDeletion}
          className="shrink-0 rounded-lg px-3 py-2 text-sm font-semibold text-blue-300 dark:text-blue-600 active:bg-background/10"
        >
          {t("undo")}
        </button>
      </div>
    </div>
  );
}
