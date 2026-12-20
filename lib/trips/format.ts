const dateFormat: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
};

// "12 mars 2027 → 18 mars 2027", one side alone when only one date is known, null when none is.
export function formatTripDates(trip: {
  startDate: string | null;
  endDate: string | null;
}): string | null {
  const dates = [trip.startDate, trip.endDate]
    .filter((date): date is string => date !== null)
    .map((date) => new Date(date).toLocaleDateString("fr-FR", dateFormat));
  return dates.length > 0 ? dates.join(" → ") : null;
}
