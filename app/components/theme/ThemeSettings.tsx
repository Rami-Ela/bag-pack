"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  THEME_CHANGE_EVENT,
  ThemePreference,
  readThemePreference,
} from "@/lib/theme";

const OPTIONS: { value: ThemePreference; Icon: typeof Sun }[] = [
  { value: "system", Icon: Monitor },
  { value: "light", Icon: Sun },
  { value: "dark", Icon: Moon },
];

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  // Another tab of the app changed the preference.
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function ThemeSettings() {
  const t = useTranslations("theme");
  const preference = useSyncExternalStore(
    subscribe,
    readThemePreference,
    () => "system" as const,
  );

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium text-foreground">{t("title")}</h2>
      <div className="flex bg-muted rounded-xl p-1">
        {OPTIONS.map(({ value, Icon }) => {
          const selected = preference === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={selected}
              onClick={() => window.__setTheme?.(value)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                selected
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground"
              }`}
            >
              <Icon className="w-4 h-4" />
              {t(value)}
            </button>
          );
        })}
      </div>
    </section>
  );
}
