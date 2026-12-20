"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Template } from "@/app/types/trips";
import { CreateTripVars } from "@/app/hooks/useTripMutations";
import { TemplatePicker } from "./TemplatePicker";
import { DateRangeField, TripDateRange } from "@/app/components/ui/date-range-sheet";

const noDates: TripDateRange = { startDate: null, endDate: null };

interface Props {
  templates: Template[];
  onSubmit: (vars: CreateTripVars) => void;
  isPending: boolean;
}

export function CreateTripForm({ templates, onSubmit, isPending }: Props) {
  const t = useTranslations("createTripForm");
  const [name, setName] = useState("");
  const [destination, setDestination] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [dates, setDates] = useState<TripDateRange>(noDates);

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name,
      destination: destination || null,
      templateId,
      ...dates,
    });
    setName("");
    setDestination("");
    setTemplateId(null);
    setDates(noDates);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t("namePlaceholder")}
        className="w-full px-3 py-3 text-base border border-input rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-muted-foreground"
        required
      />
      <input
        type="text"
        value={destination}
        onChange={(e) => setDestination(e.target.value)}
        placeholder={t("destinationPlaceholder")}
        className="w-full px-3 py-3 text-base border border-input rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-muted-foreground"
      />

      <TemplatePicker
        templates={templates}
        value={templateId}
        onChange={setTemplateId}
      />

      <DateRangeField value={dates} onChange={setDates} />

      <button
        type="submit"
        disabled={isPending}
        className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-900 text-white text-sm font-medium rounded-lg transition-colors"
      >
        {t("submit")}
      </button>
    </form>
  );
}
