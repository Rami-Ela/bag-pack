export function tripPath(tripId: string): string {
  return `/trips/${encodeURIComponent(tripId)}`;
}
