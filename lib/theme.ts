export const THEME_PREFERENCES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const THEME_STORAGE_KEY = "theme";
// Fired on window by __setTheme, so the settings control re-reads the preference.
export const THEME_CHANGE_EVENT = "themechange";

declare global {
  interface Window {
    __setTheme?: (preference: ThemePreference) => void;
  }
}

export function readThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return THEME_PREFERENCES.find((p) => p === stored) ?? "system";
  } catch {
    return "system";
  }
}

// Runs in <head> before the first paint, so the page never flashes the wrong theme.
// It sets data-theme="light|dark" on <html>, which globals.css and the `dark:` variant read,
// and follows the system setting while the preference is "system".
// The colours are the header colour (--card) of each scheme, as in the viewport themeColor.
export const THEME_SCRIPT = `(function () {
  var KEY = ${JSON.stringify(THEME_STORAGE_KEY)};
  var mq = window.matchMedia("(prefers-color-scheme: dark)");
  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function apply(pref) {
    var dark = pref === "dark" || (pref !== "light" && mq.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) {
      m.setAttribute("content", dark ? "#171717" : "#ffffff");
    });
  }
  window.__setTheme = function (pref) {
    try {
      if (pref === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, pref);
    } catch (e) {}
    apply(pref);
    window.dispatchEvent(new Event(${JSON.stringify(THEME_CHANGE_EVENT)}));
  };
  mq.addEventListener("change", function () { apply(stored()); });
  apply(stored());
  // The theme-color meta tags may come after this script in <head>.
  document.addEventListener("DOMContentLoaded", function () { apply(stored()); });
})();`;
