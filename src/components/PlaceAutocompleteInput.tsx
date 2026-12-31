import { useEffect, useRef } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import type { TourOrigin } from '../types/tour';
import { emitGmpQuotaExceeded, isQuotaError } from '../utils/quota';

interface PlaceAutocompleteInputProps {
  onSelectOrigin: (origin: TourOrigin) => void;
  placeholder?: string;
}

/**
 * Mounts Google Maps Platform's modern `PlaceAutocompleteElement` imperatively
 * via useRef + useEffect to avoid React JSX property stringification issues (CF8).
 */
export function PlaceAutocompleteInput({
  onSelectOrigin,
  placeholder = 'Search a starting landmark, cafe, or neighborhood…',
}: PlaceAutocompleteInputProps) {
  const placesLib = useMapsLibrary('places');
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onSelectOrigin);

  useEffect(() => {
    callbackRef.current = onSelectOrigin;
  }, [onSelectOrigin]);

  useEffect(() => {
    if (!placesLib || !containerRef.current) return;

    const autocomplete = new placesLib.PlaceAutocompleteElement();
    autocomplete.setAttribute('placeholder', placeholder);
    autocomplete.style.width = '100%';

    const handleSelect = (e: Event) => {
      const event = e as google.maps.places.PlacePredictionSelectEvent;
      if (!event.placePrediction) return;
      const place = event.placePrediction.toPlace();
      void place
        .fetchFields({ fields: ['id', 'displayName', 'formattedAddress', 'location'] })
        .then(() => {
          if (!place.location) return;
          const lat =
            typeof place.location.lat === 'function'
              ? place.location.lat()
              : Number(place.location.lat);
          const lng =
            typeof place.location.lng === 'function'
              ? place.location.lng()
              : Number(place.location.lng);
          callbackRef.current({
            label: place.displayName || place.formattedAddress || 'Selected start',
            location: { lat, lng },
            placeId: place.id,
          });
        })
        .catch((err: unknown) => {
          if (isQuotaError(err)) {
            emitGmpQuotaExceeded();
          }
          console.error('Autocomplete fetchFields failed:', err);
        });
    };

    autocomplete.addEventListener('gmp-select', handleSelect);
    const container = containerRef.current;
    container.innerHTML = '';
    container.appendChild(autocomplete);

    return () => {
      autocomplete.removeEventListener('gmp-select', handleSelect);
      container.innerHTML = '';
    };
  }, [placesLib, placeholder]);

  return (
    <div
      ref={containerRef}
      className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white overflow-hidden focus-within:border-[#0F4C5C] focus-within:ring-2 focus-within:ring-[#0F4C5C]/15 transition-all"
    />
  );
}
