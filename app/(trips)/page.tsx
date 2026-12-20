import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { tripPath } from "@/lib/trips/paths";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ trip?: string | string[] }>;
}) {
  // Reminders sent before trips had their own URL link to "/?trip=<id>".
  const { trip } = await searchParams;
  if (typeof trip === "string") redirect(tripPath(trip));

  const t = await getTranslations("page");
  return (
    <div className="flex-1 flex items-center justify-center text-muted-foreground/70">
      <p>{t("emptyState")}</p>
    </div>
  );
}
