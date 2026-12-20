"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AuthFormState, changePassword, logout } from "@/app/actions/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-rules";
import { NotificationSettings } from "@/app/components/notifications/NotificationSettings";
import { AppTabBar } from "@/app/components/nav/AppTabBar";
import { ThemeSettings } from "@/app/components/theme/ThemeSettings";

const INPUT_CLASS =
  "w-full px-3 py-3 text-base border border-input rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-muted-foreground";

interface Props {
  email: string;
}

export function AccountView({ email }: Props) {
  const t = useTranslations("auth");
  const [state, action, isPending] = useActionState<AuthFormState, FormData>(
    changePassword,
    undefined,
  );

  const handleLogout = async () => {
    await logout();
    // Full reload so the React Query cache of this user is dropped.
    window.location.assign("/login");
  };

  return (
    <div className="min-h-dvh bg-canvas flex flex-col">
      <div className="flex-1 flex items-center justify-center p-4 pt-[max(1.5rem,env(safe-area-inset-top))] md:pt-4">
        <div className="w-full max-w-sm bg-card rounded-xl shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-foreground">
              {t("account.title")}
            </h1>
            <Link
              href="/"
              className="hidden md:inline text-sm text-blue-600 dark:text-blue-400 hover:underline"
            >
              {t("account.back")}
            </Link>
          </div>
          <p className="text-sm text-muted-foreground">{email}</p>

          <form action={action} className="space-y-3">
            <h2 className="text-sm font-medium text-foreground">
              {t("account.changePassword")}
            </h2>
            <input
              name="currentPassword"
              type="password"
              placeholder={t("account.currentPasswordPlaceholder")}
              autoComplete="current-password"
              className={INPUT_CLASS}
              required
            />
            <input
              name="newPassword"
              type="password"
              placeholder={t("account.newPasswordPlaceholder")}
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              className={INPUT_CLASS}
              required
            />
            {state?.error && (
              <p className="text-sm text-destructive">
                {t(`errors.${state.error}`)}
              </p>
            )}
            {state?.success && (
              <p className="text-sm text-green-600 dark:text-green-400">
                {t("account.passwordChanged")}
              </p>
            )}
            <button
              type="submit"
              disabled={isPending}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-900 text-white text-sm font-medium rounded-lg transition-colors"
            >
              {t("account.submit")}
            </button>
          </form>

          <ThemeSettings />

          <NotificationSettings />

          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-3 border border-input hover:bg-muted text-foreground/80 text-sm font-medium rounded-lg transition-colors"
          >
            {t("account.logout")}
          </button>
        </div>
      </div>
      <AppTabBar />
    </div>
  );
}
