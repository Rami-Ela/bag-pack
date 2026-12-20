"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight, Plus } from "lucide-react";
import { Template, Trip } from "@/app/types/trips";
import { CreateTripVars } from "@/app/hooks/useTripMutations";
import { CreateTripForm } from "./CreateTripForm";
import { TripCard } from "./TripCard";
import { BottomSheet } from "@/app/components/ui/bottom-sheet";
import { AppTabBar } from "@/app/components/nav/AppTabBar";
import { groupTripsByStatus, localToday } from "@/lib/trips/status";

// "loading" and "error" only when there is no list to show yet: a failed background
// refetch keeps the cached list on screen.
export type TripListState = "loading" | "error" | "ready";

interface Props {
  trips: Trip[];
  listState: TripListState;
  onRetry: () => void;
  templates: Template[];
  selectedTripId: string | null | undefined;
  onCreateTrip: (vars: CreateTripVars) => void;
  createTripPending: boolean;
}

export function TripSidebar({
  trips,
  listState,
  onRetry,
  templates,
  selectedTripId,
  onCreateTrip,
  createTripPending,
}: Props) {
  const t = useTranslations("sidebar");
  const { ongoing, upcoming, past } = groupTripsByStatus(trips, localToday());
  const [isCreating, setIsCreating] = useState(false);

  const renderCards = (list: Trip[]) =>
    list.map((trip) => (
      <TripCard
        key={trip.id}
        trip={trip}
        isSelected={selectedTripId === trip.id}
      />
    ));

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 pt-[max(1.5rem,env(safe-area-inset-top))] md:pt-4 border-b border-border bg-card">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-foreground">{t("title")}</h1>
          {/* On mobile the tab bar takes over these links. */}
          <div className="hidden md:flex gap-3">
            <Link
              href="/templates"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              {t("templates")}
            </Link>
            <Link
              href="/account"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              {t("account")}
            </Link>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto p-2 bg-canvas">
        {listState === "loading" && (
          <div role="status" aria-label={t("loading")}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="mb-2 rounded-xl border border-border bg-card px-4 py-4 animate-pulse motion-reduce:animate-none"
              >
                <div className="h-5 w-2/5 rounded bg-muted" />
                <div className="mt-1.5 h-4 w-1/4 rounded bg-muted/60" />
              </div>
            ))}
          </div>
        )}
        {listState === "error" && (
          <div role="alert" className="mt-8 flex flex-col items-center gap-3">
            <p className="text-sm text-muted-foreground">{t("loadFailed")}</p>
            <button
              onClick={onRetry}
              className="h-11 rounded-xl border border-input bg-card px-5 text-sm font-medium text-foreground/80 active:bg-muted"
            >
              {t("retry")}
            </button>
          </div>
        )}
        {listState === "ready" && trips.length === 0 && (
          <p className="text-sm text-muted-foreground/70 text-center mt-8">
            {t("noTrips")}
          </p>
        )}
        {ongoing.length > 0 && (
          <section className="mb-2">
            <SectionTitle>{t("ongoing")}</SectionTitle>
            {renderCards(ongoing)}
          </section>
        )}
        {upcoming.length > 0 && (
          <section className="mb-2">
            <SectionTitle>{t("upcoming")}</SectionTitle>
            {renderCards(upcoming)}
          </section>
        )}
        {past.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer list-none px-1 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground/70 hover:text-muted-foreground">
              <ChevronRight
                aria-hidden
                className="inline-block w-3.5 h-3.5 align-[-2px] transition-transform group-open:rotate-90"
              />{" "}
              {t("past", { count: past.length })}
            </summary>
            {renderCards(past)}
          </details>
        )}
      </nav>

      {/* At the bottom, within thumb reach; the list is what the screen opens on. */}
      <div className="p-4 bg-card border-t border-border">
        <button
          type="button"
          onClick={() => setIsCreating(true)}
          className="w-full flex items-center justify-center gap-2 py-3 bg-blue-600 hover:bg-blue-700 active:bg-blue-700 text-white text-base font-medium rounded-xl transition-colors"
        >
          <Plus className="w-5 h-5" />
          {t("newTrip")}
        </button>
      </div>

      <AppTabBar />

      <BottomSheet
        open={isCreating}
        onOpenChange={setIsCreating}
        title={t("newTrip")}
      >
        <CreateTripForm
          templates={templates}
          onSubmit={(vars) => {
            onCreateTrip(vars);
            setIsCreating(false);
          }}
          isPending={createTripPending}
        />
      </BottomSheet>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="px-1 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground/70">
      {children}
    </h2>
  );
}
