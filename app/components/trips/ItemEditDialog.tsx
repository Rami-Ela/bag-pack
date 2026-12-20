"use client";

import { useRef, useState } from "react";
import { useMessages, useTranslations } from "next-intl";
import { Dialog } from "@base-ui/react/dialog";
import { Category, Item, ItemPatch } from "@/app/types/trips";
import { Button } from "@/components/ui/button";
import { useVisualViewportHeight } from "@/app/hooks/useVisualViewportHeight";

interface Props {
  // The item being edited, null when the dialog is closed.
  item: Item | null;
  categories: Category[];
  onClose: () => void;
  onSave: (item: Item, patch: ItemPatch) => void;
  onDelete: (item: Item) => void;
}

// Dialog to fix an item's name or category without deleting and re-creating it.
export function ItemEditDialog({
  item,
  categories,
  onClose,
  onSave,
  onDelete,
}: Props) {
  // The last item stays rendered while the dialog fades out, instead of an empty dialog.
  const [shownItem, setShownItem] = useState(item);
  if (item && item !== shownItem) setShownItem(item);

  // iOS does not shrink the page when the keyboard opens: the dialog is centered in the
  // visible area so the input and button stay above the keyboard.
  const viewportHeight = useVisualViewportHeight();
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <Dialog.Root
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <Dialog.Viewport
          className="fixed inset-x-0 top-0 z-50 flex items-center justify-center p-4"
          style={{ height: viewportHeight ?? "100dvh" }}
        >
          {/* Focus goes to the title, not the input: opening the keyboard right away would
              hide the categories, which are the other half of the dialog. */}
          <Dialog.Popup
            initialFocus={titleRef}
            className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-card p-4 shadow-xl outline-none transition-[opacity,scale] duration-200 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 motion-reduce:transition-none"
          >
            {shownItem && (
              <ItemEditForm
                // Fresh form state for each item opened
                key={shownItem.id}
                item={shownItem}
                categories={categories}
                titleRef={titleRef}
                onSave={(patch) => {
                  if (Object.keys(patch).length > 0) onSave(shownItem, patch);
                  onClose();
                }}
                // Deletion is deferred with an undo toast, so it needs no confirmation here
                onDelete={() => {
                  onDelete(shownItem);
                  onClose();
                }}
              />
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ItemEditForm({
  item,
  categories,
  titleRef,
  onSave,
  onDelete,
}: {
  item: Item;
  categories: Category[];
  titleRef: React.RefObject<HTMLHeadingElement | null>;
  onSave: (patch: ItemPatch) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("itemEditDialog");
  const messages = useMessages();
  const presets = (messages?.presets ?? {}) as Record<string, string>;
  const categoryTranslations = (messages?.categories ?? {}) as Record<
    string,
    string
  >;
  // Preset items store a key ("toothbrush") shown translated: the input holds the
  // translation, and the key is only replaced if the user actually changes the text.
  const displayName = presets[item.name] ?? item.name;
  const initialCategoryId = item.category?.id ?? null;
  const [name, setName] = useState(displayName);
  const [categoryId, setCategoryId] = useState(initialCategoryId);

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const patch: ItemPatch = {};
    if (trimmed !== displayName) patch.name = trimmed;
    if (categoryId !== initialCategoryId) patch.categoryId = categoryId;
    onSave(patch);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Dialog.Title
        ref={titleRef}
        tabIndex={-1}
        className="text-lg font-semibold text-foreground outline-none"
      >
        {t("title")}
      </Dialog.Title>

      <label className="flex flex-col gap-1">
        <span className="pl-1 text-xs text-muted-foreground">{t("name")}</span>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          enterKeyHint="done"
          autoComplete="off"
          required
          className="h-12 rounded-xl border border-input px-4 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </label>

      <div className="flex flex-col gap-1">
        <span className="pl-1 text-xs text-muted-foreground">{t("category")}</span>
        <div
          role="group"
          aria-label={t("category")}
          className="flex flex-wrap gap-2"
        >
          {categories.map((cat) => {
            const selected = cat.id === categoryId;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={selected}
                // A second tap clears the category, as in the add form
                onClick={() => setCategoryId(selected ? null : cat.id)}
                className={`h-9 rounded-full border px-3 text-sm whitespace-nowrap transition-colors ${
                  selected
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-input bg-card text-foreground/80"
                }`}
              >
                {categoryTranslations[cat.name] ?? cat.name}
              </button>
            );
          })}
        </div>
      </div>

      <Button
        type="submit"
        disabled={!name.trim()}
        className="mt-1 h-12 w-full rounded-xl text-base font-medium"
      >
        {t("save")}
      </Button>

      <Button
        type="button"
        variant="destructive"
        onClick={onDelete}
        className="-mt-2 h-12 w-full rounded-xl text-base font-medium"
      >
        {t("delete")}
      </Button>
    </form>
  );
}
