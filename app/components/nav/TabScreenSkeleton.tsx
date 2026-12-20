import { useTranslations } from "next-intl";
import { AppTabBar } from "./AppTabBar";

// Fallback for the loading.tsx of top-level tab screens. Tab routes are dynamic, so without a
// loading boundary Next prefetches nothing and a tap waits for the server. Rendering the tab bar
// here lets the tapped tab turn active at once.
export function TabScreenSkeleton() {
  const t = useTranslations("tabBar");

  return (
    <div className="min-h-dvh bg-canvas flex flex-col">
      <div
        role="status"
        aria-label={t("loading")}
        className="flex-1 w-full max-w-xl mx-auto space-y-4 p-4 pt-[max(1.5rem,env(safe-area-inset-top))] md:pt-4 animate-pulse motion-reduce:animate-none"
      >
        <div className="h-7 w-1/3 rounded bg-muted" />
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-border bg-card px-4 py-4"
          >
            <div className="h-5 w-2/5 rounded bg-muted" />
            <div className="mt-1.5 h-4 w-1/4 rounded bg-muted/60" />
          </div>
        ))}
      </div>
      <AppTabBar />
    </div>
  );
}
