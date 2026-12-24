"use client";

import { useEffect, useRef, useState } from "react";
import { useMessages, useTranslations } from "next-intl";
import { CalendarDays, ChevronLeft, Trash2, Users } from "lucide-react";
import { Category, Item, ItemPatch, Trip } from "@/app/types/trips";
import { ItemRow } from "./ItemRow";
import { ItemEditDialog } from "./ItemEditDialog";
import { AddItemForm } from "./AddItemForm";
import { ConfettiBurst } from "./ConfettiBurst";
import { DateRangeSheet } from "@/app/components/ui/date-range-sheet";
import { formatTripDates } from "@/lib/trips/format";
import { useVisualViewportHeight } from "@/app/hooks/useVisualViewportHeight";

function groupByCategory(
  items: Item[],
): { label: string | null; items: Item[] }[] {
  const groups: { label: string | null; items: Item[] }[] = [];
  const seen = new Map<string | null, Item[]>();
  for (const item of items) {
    const key = item.category?.name ?? null;
    if (!seen.has(key)) {
      const bucket: Item[] = [];
      seen.set(key, bucket);
      groups.push({ label: key, items: bucket });
    }
    seen.get(key)!.push(item);
  }
  // Uncategorized items sink to the bottom
  const nullIdx = groups.findIndex((g) => g.label === null);
  if (nullIdx > 0) groups.push(groups.splice(nullIdx, 1)[0]);
  return groups;
}

function ProgressGauge({
  done,
  total,
  label,
  completeLabel,
}: {
  done: number;
  total: number;
  label: string;
  completeLabel: string;
}) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const isComplete = total > 0 && done === total;

  // Confetti fire only on the transition to complete, not when a list is opened already complete
  const [wasComplete, setWasComplete] = useState(isComplete);
  const [burstCount, setBurstCount] = useState(0);
  if (isComplete !== wasComplete) {
    setWasComplete(isComplete);
    if (isComplete) setBurstCount((count) => count + 1);
  }

  return (
    <div className="relative mt-3">
      {burstCount > 0 && <ConfettiBurst key={burstCount} />}
      <div className="flex justify-between text-xs text-muted-foreground mb-1">
        <span>{label}</span>
        <span>{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 bg-muted rounded-full overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${isComplete ? "bg-green-500" : "bg-blue-500"}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {/* Mounted only once complete, so the entry animation plays when the last item is checked */}
      {isComplete && (
        <p
          key={completeLabel}
          className="mt-2 text-center text-sm font-medium text-green-600 dark:text-green-400 animate-in fade-in zoom-in-50 duration-500 motion-reduce:animate-none"
        >
          {completeLabel}
        </p>
      )}
    </div>
  );
}

interface Props {
  trip: Trip;
  categories: Category[];
  onBack: () => void;
  onAddItem: (vars: {
    name: string;
    quantity: number;
    categoryId: string | null;
  }) => void;
  addItemPending: boolean;
  onTogglePacked: (item: Item) => void;
  onToggleBroughtBack: (item: Item) => void;
  onDeleteItem: (item: Item) => void;
  onDeleteTrip: () => void;
  onUpdateItem: (item: Item, patch: ItemPatch) => void;
  onUpdateDates: (dates: {
    startDate: string | null;
    endDate: string | null;
  }) => void;
  onOpenParticipants: () => void;
}

export function TripDetail({
  trip,
  categories,
  onBack,
  onAddItem,
  addItemPending,
  onTogglePacked,
  onToggleBroughtBack,
  onDeleteItem,
  onDeleteTrip,
  onUpdateItem,
  onUpdateDates,
  onOpenParticipants,
}: Props) {
  const t = useTranslations("tripDetail");
  const messages = useMessages();
  const categoryTranslations = (messages?.categories ?? {}) as Record<
    string,
    string
  >;
  const [tab, setTab] = useState<"packing" | "return">("packing");
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [isEditingDates, setIsEditingDates] = useState(false);
  // While the add-item input has focus, the keyboard leaves little height: on mobile the
  // header keeps only the title row (no dates, tabs or gauge) so the list stays visible.
  // It folds once the keyboard is open, not on focus: folding while iOS pans the page to the
  // input moved the input mid-pan and made the page jump.
  const [isTyping, setIsTyping] = useState(false);
  const keyboardOpen = useVisualViewportHeight() !== null;
  const hiddenWhileTyping = isTyping && keyboardOpen ? "max-md:hidden" : "";

  // After an add, bring the new item into view. It is appended last to trip.items,
  // whatever category group it is rendered in.
  const listRef = useRef<HTMLDivElement>(null);
  const scrollToAddedItem = useRef(false);
  const lastItemId = trip.items.at(-1)?.id;
  useEffect(() => {
    if (!scrollToAddedItem.current || !lastItemId) return;
    scrollToAddedItem.current = false;
    listRef.current
      ?.querySelector(`[data-item-id="${CSS.escape(lastItemId)}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [lastItemId]);

  const visibleItems =
    tab === "return" ? trip.items.filter((i) => i.packed) : trip.items;

  const packedCount = trip.items.filter((i) => i.packed).length;
  const broughtBackCount = trip.items.filter(
    (i) => i.packed && i.broughtBack,
  ).length;
  const progress =
    tab === "packing"
      ? { done: packedCount, total: trip.items.length }
      : { done: broughtBackCount, total: packedCount };

  const dates = {
    startDate: trip.startDate?.slice(0, 10) ?? null,
    endDate: trip.endDate?.slice(0, 10) ?? null,
  };
  // Moving the start past the end drags the end along, so the range stays valid.
  const datesLabel = formatTripDates(trip);

  const isShared = trip.members.length > 0 || !trip.isOwner;
  // The participants sheet needs a saved trip (the invite is created against its id).
  const canShare = !trip.id.startsWith("temp-");

  const isEmpty =
    trip.items.length === 0 ||
    (tab === "return" && trip.items.every((i) => !i.packed));

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 pt-[max(1.5rem,env(safe-area-inset-top))] md:pt-4 pb-3 bg-card border-b border-border">
        <div
          className={`flex items-center gap-3 mb-3 ${hiddenWhileTyping ? "max-md:mb-0" : ""}`}
        >
          <button
            onClick={onBack}
            aria-label={t("back")}
            className="md:hidden flex items-center justify-center w-9 h-9 rounded-full hover:bg-muted text-muted-foreground transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold text-foreground leading-tight">
              {trip.name}
            </h2>
            {trip.destination && (
              <p className="text-sm text-muted-foreground">📍 {trip.destination}</p>
            )}
            {/* Dates are a subtitle, edited in a sheet: the header leaves its height to the list.
                Only the owner edits them; members see them as plain text. */}
            {trip.isOwner ? (
              <button
                type="button"
                onClick={() => setIsEditingDates(true)}
                aria-label={t("editDates")}
                className={`-ml-1 flex max-w-full items-center gap-1.5 rounded-md px-1 py-1 text-sm transition-colors hover:bg-muted active:bg-muted ${
                  datesLabel ? "text-muted-foreground" : "text-blue-600 dark:text-blue-400"
                } ${hiddenWhileTyping}`}
              >
                <CalendarDays className="h-4 w-4 shrink-0" />
                <span className="truncate">{datesLabel ?? t("addDates")}</span>
              </button>
            ) : (
              datesLabel && (
                <p
                  className={`flex max-w-full items-center gap-1.5 py-1 text-sm text-muted-foreground ${hiddenWhileTyping}`}
                >
                  <CalendarDays className="h-4 w-4 shrink-0" />
                  <span className="truncate">{datesLabel}</span>
                </p>
              )
            )}
          </div>
          {canShare && (
            <button
              type="button"
              onClick={onOpenParticipants}
              aria-label={t("participants")}
              title={t("participants")}
              className={`shrink-0 flex items-center justify-center gap-1 h-11 min-w-11 px-2 rounded-full text-muted-foreground hover:bg-muted active:bg-muted transition-colors ${trip.isOwner ? "" : "-mr-2"}`}
            >
              <Users className="w-5 h-5" />
              {isShared && (
                <span className="text-sm font-medium">{trip.members.length + 1}</span>
              )}
            </button>
          )}
          {trip.isOwner && (
            <button
              onClick={onDeleteTrip}
              aria-label={t("deleteTrip")}
              title={t("deleteTrip")}
              className="shrink-0 flex items-center justify-center w-11 h-11 -mr-2 rounded-full text-destructive hover:bg-destructive/10 active:bg-destructive/10 transition-colors"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className={`flex bg-muted rounded-xl p-1 ${hiddenWhileTyping}`}>
          <button
            onClick={() => setTab("packing")}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${
              tab === "packing"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            {t("packingTab")}
          </button>
          <button
            onClick={() => setTab("return")}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${
              tab === "return"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            {t("returnTab")}
          </button>
        </div>

        {progress.total > 0 && (
          <div className={hiddenWhileTyping}>
            <ProgressGauge
              // Fresh state per trip and tab, so switching never triggers confetti
              key={`${trip.id}-${tab}`}
              done={progress.done}
              total={progress.total}
              label={t(
                tab === "packing" ? "packingProgress" : "returnProgress",
                progress,
              )}
              completeLabel={t(
                tab === "packing" ? "packingComplete" : "returnComplete",
              )}
            />
          </div>
        )}
      </div>

      {/* Items list */}
      <div
        ref={listRef}
        className="flex-1 overflow-y-auto p-4 bg-canvas space-y-4"
      >
        {isEmpty ? (
          <p className="text-center text-muted-foreground/70 mt-16 text-sm">
            {trip.items.length === 0 ? t("noItems") : t("noPackedItems")}
          </p>
        ) : (
          groupByCategory(visibleItems).map(({ label, items }) => (
            <div key={label ?? "__uncategorized__"}>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground/70 px-1 mb-2">
                {label
                  ? (categoryTranslations[label] ?? label)
                  : (categoryTranslations["other"] ?? "Autre")}
              </h3>
              <div className="space-y-2">
                {items.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    tab={tab}
                    onToggle={() =>
                      tab === "packing"
                        ? onTogglePacked(item)
                        : onToggleBroughtBack(item)
                    }
                    onEdit={() => setEditingItem(item)}
                    onDelete={() => onDeleteItem(item)}
                    onUpdateQuantity={(quantity) =>
                      onUpdateItem(item, { quantity })
                    }
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add item form — packing tab only */}
      {tab === "packing" && (
        <div className="p-4 bg-card border-t border-border">
          <AddItemForm
            categories={categories}
            onSubmit={(vars) => {
              scrollToAddedItem.current = true;
              onAddItem(vars);
            }}
            isPending={addItemPending}
            onTypingChange={setIsTyping}
          />
        </div>
      )}

      <DateRangeSheet
        open={isEditingDates}
        onOpenChange={setIsEditingDates}
        value={dates}
        onConfirm={onUpdateDates}
      />

      <ItemEditDialog
        item={editingItem}
        categories={categories}
        onClose={() => setEditingItem(null)}
        onSave={onUpdateItem}
        onDelete={onDeleteItem}
      />
    </div>
  );
}
