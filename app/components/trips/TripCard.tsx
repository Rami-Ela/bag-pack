'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Trip } from '@/app/types/trips';
import { tripPath } from '@/lib/trips/paths';
import { formatTripDates } from '@/lib/trips/format';
import { markOpenedFromList } from './trip-navigation';

interface Props {
  trip: Trip;
  isSelected: boolean;
}

export function TripCard({ trip, isSelected }: Props) {
  const t = useTranslations('tripCard');
  const dates = formatTripDates(trip);

  return (
    <div
      className={`flex items-center rounded-xl mb-2 border transition-colors ${
        isSelected ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800' : 'bg-card border-border'
      }`}
    >
      {/* Full prefetch: the trip route is dynamic, and opening it must not wait for the server */}
      <Link
        href={tripPath(trip.id)}
        prefetch
        onClick={markOpenedFromList}
        className="flex-1 text-left px-4 py-4"
      >
        <div className="flex flex-wrap items-center gap-x-2">
          <p className={`font-semibold text-base ${isSelected ? 'text-blue-700 dark:text-blue-300' : 'text-foreground'}`}>
            {trip.name}
          </p>
          {(trip.members.length > 0 || !trip.isOwner) && (
            <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              {t('shared')}
            </span>
          )}
        </div>
        {trip.destination && (
          <p className="text-sm text-muted-foreground/70 mt-0.5">📍 {trip.destination}</p>
        )}
        {dates && <p className="text-sm text-muted-foreground/70 mt-0.5">🗓️ {dates}</p>}
        <p className="text-sm text-muted-foreground/70 mt-0.5">
          {t('itemCount', { count: trip.items?.length ?? 0 })}
        </p>
      </Link>
    </div>
  );
}
