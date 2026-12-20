"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { format, isBefore, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { getDefaultClassNames, type DateRange } from "react-day-picker";
import { Calendar } from "@/components/ui/calendar";
import { BottomSheet } from "@/app/components/ui/bottom-sheet";
import { formatTripDates } from "@/lib/trips/format";

// Dates travel as "yyyy-MM-dd" strings, null when unset.
export interface TripDateRange {
  startDate: string | null;
  endDate: string | null;
}

const toDate = (value: string | null) => (value ? parseISO(value) : undefined);
const toValue = (date: Date | undefined) =>
  date ? format(date, "yyyy-MM-dd") : null;

// A tap starts a new range unless only the start is set: then it sets the return,
// or moves the start when it lands before it.
function nextRange(range: DateRange | undefined, day: Date): DateRange {
  if (!range?.from || range.to || isBefore(day, range.from)) {
    return { from: day, to: undefined };
  }
  return { from: range.from, to: day };
}

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: TripDateRange;
  onConfirm: (value: TripDateRange) => void;
}

// One calendar for both dates: tap the departure, then the return. Nothing is saved
// until the user confirms; dismissing the sheet drops the draft.
export function DateRangeSheet({ open, onOpenChange, value, onConfirm }: SheetProps) {
  const t = useTranslations("dateRange");
  const [draft, setDraft] = useState<DateRange | undefined>();

  // Each opening starts from the saved value
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      const from = toDate(value.startDate);
      setDraft(from ? { from, to: toDate(value.endDate) } : undefined);
    }
  }

  const confirm = () => {
    onConfirm({ startDate: toValue(draft?.from), endDate: toValue(draft?.to) });
    onOpenChange(false);
  };

  const summary = (label: string, date: Date | undefined) => (
    <div className="flex-1 rounded-xl bg-muted px-3 py-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={date ? "text-sm font-medium text-foreground" : "text-sm text-muted-foreground/70"}>
        {date ? format(date, "EEE d MMM", { locale: fr }) : "—"}
      </div>
    </div>
  );

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t("title")}>
      <div className="mb-3 flex gap-2">
        {summary(t("startDate"), draft?.from)}
        {summary(t("endDate"), draft?.to)}
      </div>
      <Calendar
        mode="range"
        selected={draft}
        onSelect={(_, day) => setDraft(nextRange(draft, day))}
        defaultMonth={draft?.from}
        locale={fr}
        className="mx-auto p-0 [--cell-size:--spacing(11)]"
        classNames={{ root: `w-full ${getDefaultClassNames().root}` }}
      />
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => setDraft(undefined)}
          disabled={!draft}
          className="flex-1 rounded-xl border border-input py-3 text-base font-medium text-foreground/80 transition-colors active:bg-muted disabled:opacity-40"
        >
          {t("clear")}
        </button>
        <button
          type="button"
          onClick={confirm}
          className="flex-1 rounded-xl bg-blue-600 py-3 text-base font-medium text-white transition-colors hover:bg-blue-700 active:bg-blue-700"
        >
          {t("confirm")}
        </button>
      </div>
    </BottomSheet>
  );
}

interface FieldProps {
  value: TripDateRange;
  onChange: (value: TripDateRange) => void;
}

// A single button showing the range; tapping it opens the sheet.
export function DateRangeField({ value, onChange }: FieldProps) {
  const t = useTranslations("dateRange");
  const [open, setOpen] = useState(false);
  const label = formatTripDates(value);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2 rounded-lg border border-input bg-card px-3 py-3 text-left text-base transition-colors active:bg-muted"
      >
        <CalendarDays className="h-5 w-5 shrink-0 text-muted-foreground" />
        <span className={label ? "truncate text-foreground" : "text-muted-foreground"}>
          {label ?? t("placeholder")}
        </span>
      </button>
      <DateRangeSheet open={open} onOpenChange={setOpen} value={value} onConfirm={onChange} />
    </>
  );
}
