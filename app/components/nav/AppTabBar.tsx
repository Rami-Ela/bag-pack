"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleUserRound, ClipboardList, Luggage } from "lucide-react";

const TABS = [
  { href: "/", key: "trips", icon: Luggage, matches: ["/", "/trips"] },
  {
    href: "/templates",
    key: "templates",
    icon: ClipboardList,
    matches: ["/templates"],
  },
  {
    href: "/account",
    key: "account",
    icon: CircleUserRound,
    matches: ["/account"],
  },
] as const;

const isActive = (pathname: string, matches: readonly string[]) =>
  matches.some((m) =>
    m === "/" ? pathname === "/" : pathname === m || pathname.startsWith(`${m}/`),
  );

// Mobile only: from md up the trip list header holds these links.
// Shown on top-level screens; screens that are a task (open trip, template editor) leave it out.
export function AppTabBar() {
  const t = useTranslations("tabBar");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("label")}
      className="md:hidden sticky bottom-0 z-10 shrink-0 bg-card border-t border-border pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="flex">
        {TABS.map(({ href, key, icon: Icon, matches }) => {
          const active = isActive(pathname, matches);
          return (
            <li key={key} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  active ? "text-blue-600 dark:text-blue-400" : "text-muted-foreground"
                }`}
              >
                <Icon className="size-6" aria-hidden />
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
