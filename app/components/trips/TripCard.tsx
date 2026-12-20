'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Trip } from '@/app/types/trips';
import { tripPath } from '@/lib/trips/paths';
import { markOpenedFromList } from './trip-navigation';

interface Props {
  trip: Trip;
  isSelected: boolean;
  onDelete: () => void;
}

export function TripCard({ trip, isSelected, onDelete }: Props) {
  const t = useTranslations('tripCard');

  return (
    <div
      className={`flex items-center gap-1 rounded-xl mb-2 border transition-colors ${
        isSelected ? 'bg-blue-50 border-blue-200' : 'bg-white border-gray-200'
      }`}
    >
      {/* Full prefetch: the trip route is dynamic, and opening it must not wait for the server */}
      <Link
        href={tripPath(trip.id)}
        prefetch
        onClick={markOpenedFromList}
        className="flex-1 text-left px-4 py-4"
      >
        <p className={`font-semibold text-base ${isSelected ? 'text-blue-700' : 'text-gray-800'}`}>
          {trip.name}
        </p>
        {trip.destination && (
          <p className="text-sm text-gray-400 mt-0.5">📍 {trip.destination}</p>
        )}
        {(trip.startDate || trip.endDate) && (
          <p className="text-sm text-gray-400 mt-0.5">
            🗓️{' '}
            {trip.startDate
              ? new Date(trip.startDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
              : ''}
            {trip.startDate && trip.endDate && ' → '}
            {trip.endDate
              ? new Date(trip.endDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
              : ''}
          </p>
        )}
        <p className="text-sm text-gray-400 mt-0.5">
          {t('itemCount', { count: trip.items?.length ?? 0 })}
        </p>
      </Link>
      <button
        onClick={onDelete}
        className="px-4 py-4 text-gray-300 hover:text-red-500 active:text-red-600 transition-colors text-lg"
      >
        ✕
      </button>
    </div>
  );
}
