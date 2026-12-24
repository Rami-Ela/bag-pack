"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AuthFormState, login, signup } from "@/app/actions/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-rules";

const INPUT_CLASS =
  "w-full px-3 py-3 text-base border border-input rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-muted-foreground";

interface Props {
  mode: "login" | "signup";
  // Well-formed invite token: joining happens right after authentication.
  invite?: string;
}

export function AuthForm({ mode, invite }: Props) {
  const t = useTranslations("auth");
  const [state, action, isPending] = useActionState<AuthFormState, FormData>(
    mode === "login" ? login : signup,
    undefined,
  );

  return (
    <div className="min-h-dvh bg-canvas flex items-center justify-center p-4 pt-[max(1.5rem,env(safe-area-inset-top))] md:pt-4">
      <form
        action={action}
        className="w-full max-w-sm bg-card rounded-xl shadow-sm p-6 space-y-3"
      >
        <h1 className="text-xl font-bold text-foreground mb-2">
          {t(`${mode}.title`)}
        </h1>

        {invite && <input type="hidden" name="invite" value={invite} />}
        {mode === "signup" && (
          <input
            name="name"
            type="text"
            placeholder={t("namePlaceholder")}
            className={INPUT_CLASS}
          />
        )}
        <input
          name="email"
          type="email"
          placeholder={t("emailPlaceholder")}
          autoComplete="email"
          className={INPUT_CLASS}
          required
        />
        <input
          name="password"
          type="password"
          placeholder={t("passwordPlaceholder")}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
          className={INPUT_CLASS}
          required
        />

        {state?.error && (
          <p className="text-sm text-destructive">{t(`errors.${state.error}`)}</p>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-900 text-white text-sm font-medium rounded-lg transition-colors"
        >
          {t(`${mode}.submit`)}
        </button>

        <p className="text-sm text-muted-foreground text-center">
          <Link
            href={`${mode === "login" ? "/signup" : "/login"}${invite ? `?invite=${invite}` : ""}`}
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            {t(`${mode}.switch`)}
          </Link>
        </p>
      </form>
    </div>
  );
}
