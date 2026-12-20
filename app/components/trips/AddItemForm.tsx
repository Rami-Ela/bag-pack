"use client";

import { useRef, useState } from "react";
import { useMessages, useTranslations } from "next-intl";
import { Category } from "@/app/types/trips";
import { Button } from "@/components/ui/button";

interface Props {
  categories: Category[];
  onSubmit: (vars: {
    name: string;
    quantity: number;
    categoryId: string | null;
  }) => void;
  isPending: boolean;
  onTypingChange?: (typing: boolean) => void;
}

// Form tuned for adding items in a row on mobile: the keyboard stays open and the
// category sticks between items. Quantity is adjusted afterwards on the item row.
export function AddItemForm({
  categories,
  onSubmit,
  isPending,
  onTypingChange,
}: Props) {
  const t = useTranslations("addItemForm");
  const messages = useMessages();
  const categoryTranslations = (messages?.categories ?? {}) as Record<
    string,
    string
  >;
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);

  // Keeps focus (and the mobile keyboard) on the input when a chip or the submit button is
  // tapped. It has to be mousedown: after a tap the browser still fires mousedown, which moves
  // focus, even when pointerdown was prevented.
  const keepInputFocus = (e: React.MouseEvent) => e.preventDefault();

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit({ name: trimmed, quantity: 1, categoryId });
    setName("");
    inputRef.current?.focus();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      {/* Chips instead of a select: one tap to switch, a second tap to clear, and the
          keyboard stays open because the chips never take focus from the input */}
      <div
        role="group"
        aria-label={t("categoryPlaceholder")}
        className="-mx-4 px-4 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {categories.map((cat) => {
          const selected = cat.id === categoryId;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={selected}
              onMouseDown={keepInputFocus}
              onClick={() => setCategoryId(selected ? null : cat.id)}
              className={`shrink-0 h-9 px-3 rounded-full border text-sm whitespace-nowrap transition-colors ${
                selected
                  ? "bg-blue-600 border-blue-600 text-white"
                  : "bg-card border-input text-foreground/80"
              }`}
            >
              {categoryTranslations[cat.name] ?? cat.name}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("placeholder")}
          enterKeyHint="enter"
          autoComplete="off"
          onFocus={() => onTypingChange?.(true)}
          onBlur={() => onTypingChange?.(false)}
          className="flex-1 min-w-0 h-12 px-4 border border-input rounded-xl text-base text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-muted-foreground"
          required
        />
        <Button
          type="submit"
          disabled={isPending}
          aria-label={t("submit")}
          onMouseDown={keepInputFocus}
          className="w-12 h-12 shrink-0 text-2xl font-medium rounded-xl"
        >
          +
        </Button>
      </div>
    </form>
  );
}
