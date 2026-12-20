"use client";

import { useEffect, useRef, useState } from "react";
import { useMessages, useTranslations } from "next-intl";
import { CalendarDays, Trash2 } from "lucide-react";
import { Category, Item, ItemPatch, Trip } from "@/app/types/trips";
import { ItemRow } from "./ItemRow";
import { ItemEditDialog } from "./ItemEditDialog";
import { AddItemForm } from "./AddItemForm";
import { ConfettiBurst } from "./ConfettiBurst";
import { DatePicker } from "@/app/components/ui/date-picker";
import { BottomSheet } from "@/app/components/ui/bottom-sheet";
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
      <div className="flex justify-between text-xs text-gray-500 mb-1">
        <span>{label}</span>
        <span>{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 bg-gray-100 rounded-full overflow-hidden"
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
          className="mt-2 text-center text-sm font-medium text-green-600 animate-in fade-in zoom-in-50 duration-500 motion-reduce:animate-none"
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

  const startDate = trip.startDate?.slice(0, 10) ?? "";
  const endDate = trip.endDate?.slice(0, 10) ?? "";
  // Moving the start past the end drags the end along, so the range stays valid.
  const changeStartDate = (value: string) =>
    onUpdateDates({
      startDate: value,
      endDate: endDate && endDate < value ? value : endDate || null,
    });
  const changeEndDate = (value: string) =>
    onUpdateDates({ startDate: startDate || null, endDate: value });
  const datesLabel = formatTripDates(trip);

  const isEmpty =
    trip.items.length === 0 ||
    (tab === "return" && trip.items.every((i) => !i.packed));

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 pt-[max(1.5rem,env(safe-area-inset-top))] md:pt-4 pb-3 bg-white border-b border-gray-200">
        <div
          className={`flex items-center gap-3 mb-3 ${hiddenWhileTyping ? "max-md:mb-0" : ""}`}
        >
          <button
            onClick={onBack}
            className="md:hidden flex items-center justify-center w-9 h-9 rounded-full hover:bg-gray-100 text-gray-500 transition-colors text-lg"
          >
            ←
          </button>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold text-gray-900 leading-tight">
              {trip.name}
            </h2>
            {trip.destination && (
              <p className="text-sm text-gray-500">📍 {trip.destination}</p>
            )}
            {/* Dates are a subtitle, edited in a sheet: the header leaves its height to the list */}
            <button
              type="button"
              onClick={() => setIsEditingDates(true)}
              aria-label={t("editDates")}
              className={`-ml-1 flex max-w-full items-center gap-1.5 rounded-md px-1 py-1 text-sm transition-colors hover:bg-gray-100 active:bg-gray-100 ${
                datesLabel ? "text-gray-500" : "text-blue-600"
              } ${hiddenWhileTyping}`}
            >
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span className="truncate">{datesLabel ?? t("addDates")}</span>
            </button>
          </div>
          <button
            onClick={onDeleteTrip}
            aria-label={t("deleteTrip")}
            title={t("deleteTrip")}
            className="shrink-0 flex items-center justify-center w-11 h-11 -mr-2 rounded-full text-red-500 hover:text-red-600 hover:bg-red-50 active:text-red-700 active:bg-red-50 transition-colors"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className={`flex bg-gray-100 rounded-xl p-1 ${hiddenWhileTyping}`}>
          <button
            onClick={() => setTab("packing")}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${
              tab === "packing"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500"
            }`}
          >
            {t("packingTab")}
          </button>
          <button
            onClick={() => setTab("return")}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${
              tab === "return"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500"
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
        className="flex-1 overflow-y-auto p-4 bg-gray-50 space-y-4"
      >
        {isEmpty ? (
          <p className="text-center text-gray-400 mt-16 text-sm">
            {trip.items.length === 0 ? t("noItems") : t("noPackedItems")}
          </p>
        ) : (
          groupByCategory(visibleItems).map(({ label, items }) => (
            <div key={label ?? "__uncategorized__"}>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 px-1 mb-2">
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
        <div className="p-4 bg-white border-t border-gray-200">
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

      <BottomSheet
        open={isEditingDates}
        onOpenChange={setIsEditingDates}
        title={t("editDates")}
      >
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col">
            <span className="text-xs text-gray-500 mb-1 pl-1">
              {t("startDate")}
            </span>
            <DatePicker
              value={startDate}
              onChange={changeStartDate}
              placeholder={t("datePlaceholder")}
            />
          </div>
          <div className="flex flex-col">
            <span className="text-xs text-gray-500 mb-1 pl-1">
              {t("endDate")}
            </span>
            <DatePicker
              value={endDate}
              onChange={changeEndDate}
              minDate={startDate}
              placeholder={t("datePlaceholder")}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsEditingDates(false)}
          className="mt-4 w-full py-3 bg-blue-600 hover:bg-blue-700 active:bg-blue-700 text-white text-base font-medium rounded-xl transition-colors"
        >
          {t("done")}
        </button>
      </BottomSheet>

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
