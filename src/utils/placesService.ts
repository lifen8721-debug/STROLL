import type { LatLngPoint, StopCategory, TourPlace } from '../types/tour';
import { emitGmpQuotaExceeded, isQuotaError } from './quota';
import { DEFAULT_DWELL_MINUTES, haversineMeters } from './tourSequencer';

const PLACE_FIELDS = [
  'id',
  'displayName',
  'location',
  'formattedAddress',
  'rating',
  'userRatingCount',
  'primaryTypeDisplayName',
  'editorialSummary',
  'googleMapsURI',
  'photos',
  'regularOpeningHours',
  'utcOffsetMinutes',
  'businessStatus',
  'priceLevel',
];

function computeIsOpenNow(
  regularOpeningHours: google.maps.places.OpeningHours | null | undefined,
  utcOffsetMinutes: number | null | undefined
): boolean | null {
  const periods = regularOpeningHours?.periods;
  if (!periods || periods.length === 0) return null;

  // 24/7 place check
  if (periods.length === 1 && periods[0].open && !periods[0].close) {
    return true;
  }

  // Compute local day/hour/minute using place UTC offset if available
  const now = new Date();
  let day = now.getDay();
  let mins = now.getHours() * 60 + now.getMinutes();

  if (typeof utcOffsetMinutes === 'number') {
    const localMs = now.getTime() + utcOffsetMinutes * 60_000;
    const localDate = new Date(localMs);
    day = localDate.getUTCDay();
    mins = localDate.getUTCHours() * 60 + localDate.getUTCMinutes();
  }

  const nowWeekMin = day * 1440 + mins;

  for (const period of periods) {
    const open = period.open;
    const close = period.close;
    if (!open) continue;
    const openWeekMin = open.day * 1440 + open.hour * 60 + open.minute;
    if (!close) return true;
    let closeWeekMin = close.day * 1440 + close.hour * 60 + close.minute;
    if (closeWeekMin <= openWeekMin) {
      closeWeekMin += 7 * 1440;
    }
    if (
      (nowWeekMin >= openWeekMin && nowWeekMin < closeWeekMin) ||
      (nowWeekMin + 7 * 1440 >= openWeekMin && nowWeekMin + 7 * 1440 < closeWeekMin)
    ) {
      return true;
    }
  }

  return false;
}

function mapPlaceToTourPlace(place: google.maps.places.Place, category: StopCategory): TourPlace | null {
  if (!place.id || !place.location || !place.displayName) return null;
  if (place.businessStatus === 'CLOSED_PERMANENTLY') return null;

  let photoUrl: string | undefined;
  try {
    photoUrl = place.photos?.[0]?.getURI({ maxWidth: 480, maxHeight: 320 });
  } catch {
    photoUrl = undefined;
  }

  const lat = typeof place.location.lat === 'function' ? place.location.lat() : Number(place.location.lat);
  const lng = typeof place.location.lng === 'function' ? place.location.lng() : Number(place.location.lng);

  return {
    id: place.id,
    name: place.displayName,
    category,
    location: { lat, lng },
    address: place.formattedAddress ?? undefined,
    rating: place.rating ?? null,
    userRatingCount: place.userRatingCount ?? null,
    primaryTypeLabel: place.primaryTypeDisplayName ?? undefined,
    editorialSummary: place.editorialSummary ?? undefined,
    googleMapsURI: place.googleMapsURI ?? undefined,
    photoUrl,
    isOpenNow: computeIsOpenNow(place.regularOpeningHours, place.utcOffsetMinutes),
    priceLevel: place.priceLevel ?? null,
    weekdayDescriptions: place.regularOpeningHours?.weekdayDescriptions ?? undefined,
    suggestedDwellMinutes: DEFAULT_DWELL_MINUTES[category],
  };
}

/**
 * Fetches real nearby landmarks, cafes, and scenic viewpoints around `center`
 * using the modern Places API (New) SDK (`Place.searchNearby` & `Place.searchByText`).
 */
export async function fetchNearbyTourPlaces(
  placesLib: google.maps.PlacesLibrary,
  center: LatLngPoint,
  radiusMeters: number
): Promise<TourPlace[]> {
  const { Place, SearchNearbyRankPreference } = placesLib;
  const clampedRadius = Math.min(Math.max(radiusMeters, 600), 5000);

  const landmarkReq: google.maps.places.SearchNearbyRequest = {
    fields: PLACE_FIELDS,
    locationRestriction: { center, radius: clampedRadius },
    includedPrimaryTypes: [
      'tourist_attraction',
      'historical_landmark',
      'museum',
      'art_gallery',
    ],
    maxResultCount: 10,
    rankPreference: SearchNearbyRankPreference.POPULARITY,
  };

  const cafeReq: google.maps.places.SearchNearbyRequest = {
    fields: PLACE_FIELDS,
    locationRestriction: { center, radius: clampedRadius },
    includedPrimaryTypes: ['cafe', 'coffee_shop', 'bakery'],
    maxResultCount: 8,
    rankPreference: SearchNearbyRankPreference.POPULARITY,
  };

  const viewpointReq: google.maps.places.SearchByTextRequest = {
    textQuery: 'scenic viewpoint lookout observation deck',
    fields: PLACE_FIELDS,
    locationBias: { center, radius: clampedRadius },
    maxResultCount: 8,
  };

  const results = await Promise.allSettled([
    Place.searchNearby(landmarkReq),
    Place.searchNearby(cafeReq),
    Place.searchByText(viewpointReq),
  ]);

  let sawQuota = false;
  let allFailed = true;
  let firstError: unknown = null;

  const deduped: Record<string, TourPlace> = {};

  const processResult = (
    res: PromiseSettledResult<{ places: google.maps.places.Place[] }>,
    category: StopCategory,
    enforceDistance: boolean
  ) => {
    if (res.status === 'fulfilled') {
      allFailed = false;
      for (const raw of res.value.places ?? []) {
        const mapped = mapPlaceToTourPlace(raw, category);
        if (!mapped) continue;
        // Text search uses locationBias (soft), so trim far-away outliers to stay walkable
        if (enforceDistance && haversineMeters(center, mapped.location) > clampedRadius * 1.35) {
          continue;
        }
        if (!deduped[mapped.id]) {
          deduped[mapped.id] = mapped;
        }
      }
    } else {
      firstError = firstError ?? res.reason;
      if (isQuotaError(res.reason)) {
        sawQuota = true;
      }
    }
  };

  processResult(results[0], 'landmark', false);
  processResult(results[1], 'cafe', false);
  processResult(results[2], 'viewpoint', true);

  if (sawQuota) {
    emitGmpQuotaExceeded();
  }

  if (allFailed && firstError) {
    throw firstError instanceof Error
      ? firstError
      : new Error('Unable to load nearby places from Google Maps.');
  }

  return Object.values(deduped);
}

/**
 * Refreshes live place details for saved tour place IDs so saved itineraries always
 * reflect up-to-date Google Maps hours, ratings, and status.
 */
export async function refreshPlacesByIds(
  placesLib: google.maps.PlacesLibrary,
  refs: Array<{ placeId: string; category: StopCategory }>
): Promise<TourPlace[]> {
  const { Place } = placesLib;
  const settled = await Promise.allSettled(
    refs.map(async (ref) => {
      const place = new Place({ id: ref.placeId });
      await place.fetchFields({ fields: PLACE_FIELDS });
      return mapPlaceToTourPlace(place, ref.category);
    })
  );

  const out: TourPlace[] = [];
  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value) {
      out.push(item.value);
    } else if (item.status === 'rejected' && isQuotaError(item.reason)) {
      emitGmpQuotaExceeded();
    }
  }
  return out;
}
