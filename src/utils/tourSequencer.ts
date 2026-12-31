import type {
  LatLngPoint,
  RouteLegInfo,
  ScheduledStop,
  StopCategory,
  TourPlace,
  TourPreferences,
  TourStop,
  WalkingPace,
} from '../types/tour';

export const PACE_SPEED_KMH: Record<WalkingPace, number> = {
  relaxed: 4.0,
  steady: 4.8,
  brisk: 5.6,
};

export const PACE_LABELS: Record<WalkingPace, { label: string; detail: string }> = {
  relaxed: { label: 'Relaxed', detail: '4.0 km/h' },
  steady: { label: 'Steady', detail: '4.8 km/h' },
  brisk: { label: 'Brisk', detail: '5.6 km/h' },
};

export const DEFAULT_DWELL_MINUTES: Record<StopCategory, number> = {
  landmark: 35,
  cafe: 25,
  viewpoint: 20,
};

export const CATEGORY_META: Record<
  StopCategory,
  { label: string; plural: string; pinBg: string; textClass: string; borderClass: string }
> = {
  landmark: {
    label: 'Landmark',
    plural: 'Landmarks',
    pinBg: '#0F4C5C',
    textClass: 'text-[#0F4C5C]',
    borderClass: 'border-[#0F4C5C]/25',
  },
  cafe: {
    label: 'Cafe',
    plural: 'Cafes',
    pinBg: '#B45309',
    textClass: 'text-amber-700',
    borderClass: 'border-amber-700/25',
  },
  viewpoint: {
    label: 'Viewpoint',
    plural: 'Viewpoints',
    pinBg: '#15803D',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-700/25',
  },
};

// Starting city presets only provide center coordinates for live Google Maps search.
// Zero place names, ratings, hours, or addresses are hardcoded.
export const STARTING_AREAS: Array<{ id: string; label: string; location: LatLngPoint }> = [
  { id: 'lisbon', label: 'Lisbon · Alfama', location: { lat: 38.7117, lng: -9.1303 } },
  { id: 'san-francisco', label: 'San Francisco · North Beach', location: { lat: 37.8005, lng: -122.4091 } },
  { id: 'london', label: 'London · South Bank', location: { lat: 51.5055, lng: -0.1144 } },
  { id: 'kyoto', label: 'Kyoto · Gion', location: { lat: 35.0037, lng: 135.7756 } },
];

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Converts straight-line meters into approximate sidewalk walking distance (~1.28x).
 */
export function estimateWalkMeters(a: LatLngPoint, b: LatLngPoint): number {
  return Math.round(haversineMeters(a, b) * 1.28);
}

/**
 * Adjusts route API walking seconds to reflect user's chosen walking pace.
 * Routes API baseline walking speed is ~4.5 km/h.
 */
export function adjustSecondsForPace(baseSeconds: number, pace: WalkingPace): number {
  const multiplier = 4.5 / PACE_SPEED_KMH[pace];
  return Math.max(60, Math.round(baseSeconds * multiplier));
}

export function estimateWalkSeconds(a: LatLngPoint, b: LatLngPoint, pace: WalkingPace): number {
  const meters = estimateWalkMeters(a, b);
  const mps = (PACE_SPEED_KMH[pace] * 1000) / 3600;
  return Math.max(60, Math.round(meters / mps));
}

export function formatDistance(meters: number): string {
  if (meters < 950) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDurationMinutes(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hr`;
  return `${hrs} hr ${mins} min`;
}

export function formatClockTime(totalMinutesFromMidnight: number): string {
  const normalized = ((Math.round(totalMinutesFromMidnight) % 1440) + 1440) % 1440;
  const hrs24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = hrs24 >= 12 ? 'PM' : 'AM';
  const hrs12 = hrs24 % 12 === 0 ? 12 : hrs24 % 12;
  return `${hrs12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function getDefaultStartTimeMinutes(): number {
  const now = new Date();
  const raw = now.getHours() * 60 + now.getMinutes();
  // Round up to next 15-minute slot; if late evening, default to 9:30 AM
  const rounded = Math.ceil(raw / 15) * 15;
  if (rounded >= 1230 || rounded < 360) return 9 * 60 + 30;
  return rounded;
}

export function getSearchRadiusForBudget(budgetMinutes: number): number {
  if (budgetMinutes <= 120) return 1100;
  if (budgetMinutes <= 180) return 1550;
  if (budgetMinutes <= 240) return 2100;
  return 2600;
}

function qualityScore(place: TourPlace, origin: LatLngPoint, maxRadius: number): number {
  const rating = place.rating ?? 4.1;
  const reviewWeight = Math.log10(Math.max(10, place.userRatingCount ?? 10));
  const dist = haversineMeters(origin, place.location);
  const proximityBoost = Math.max(0, 1 - dist / Math.max(maxRadius * 1.15, 500));
  const openBoost = place.isOpenNow === true ? 0.55 : place.isOpenNow === false ? -0.9 : 0;
  return rating * 1.45 + reviewWeight * 0.55 + proximityBoost * 1.1 + openBoost;
}

/**
 * Selects a balanced, walkable half-day sequence of nearby landmarks, cafes, and viewpoints
 * that comfortably fits inside the user's time budget.
 */
export function buildWalkableSequence(
  candidates: TourPlace[],
  origin: LatLngPoint,
  prefs: TourPreferences
): TourStop[] {
  const maxRadius = getSearchRadiusForBudget(prefs.timeBudgetMinutes);

  const eligible = candidates.filter((p) => {
    if (!prefs.enabledCategories[p.category]) return false;
    if (prefs.openNowOnly && p.isOpenNow === false) return false;
    return true;
  });

  if (eligible.length === 0) return [];

  const byCat: Record<StopCategory, TourPlace[]> = {
    landmark: [],
    cafe: [],
    viewpoint: [],
  };

  for (const p of eligible) {
    byCat[p.category].push(p);
  }

  for (const cat of ['landmark', 'cafe', 'viewpoint'] as StopCategory[]) {
    byCat[cat].sort((a, b) => qualityScore(b, origin, maxRadius) - qualityScore(a, origin, maxRadius));
  }

  // Decide ideal stop rhythm based on budget
  const targetStopCount =
    prefs.timeBudgetMinutes <= 120
      ? 3
      : prefs.timeBudgetMinutes <= 180
        ? 4
        : prefs.timeBudgetMinutes <= 240
          ? 5
          : 6;

  // Build desired slot pattern so cafes fall near the middle and viewpoints finish strong
  const activeCats = (['landmark', 'cafe', 'viewpoint'] as StopCategory[]).filter(
    (c) => prefs.enabledCategories[c] && byCat[c].length > 0
  );
  if (activeCats.length === 0) return [];

  const desiredPattern: StopCategory[] = [];
  if (targetStopCount === 3) {
    desiredPattern.push('landmark', 'cafe', 'viewpoint');
  } else if (targetStopCount === 4) {
    desiredPattern.push('landmark', 'cafe', 'landmark', 'viewpoint');
  } else if (targetStopCount === 5) {
    desiredPattern.push('landmark', 'landmark', 'cafe', 'viewpoint', 'landmark');
  } else {
    desiredPattern.push('landmark', 'cafe', 'landmark', 'viewpoint', 'cafe', 'viewpoint');
  }

  const pickedIds = new Set<string>();
  const sequence: TourStop[] = [];
  let cursor = origin;
  let elapsedMinutes = 0;

  const returnBuffer = (from: LatLngPoint) =>
    prefs.loopToStart ? Math.ceil(estimateWalkSeconds(from, origin, prefs.pace) / 60) : 0;

  const pickBestNext = (preferredCategory: StopCategory): TourPlace | null => {
    const pools = [
      preferredCategory,
      ...activeCats.filter((c) => c !== preferredCategory),
    ];

    for (const cat of pools) {
      const available = byCat[cat].filter((p) => !pickedIds.has(p.id));
      if (available.length === 0) continue;

      // Choose the candidate with best balance of quality & closeness to current cursor
      const topPool = available.slice(0, 8);
      let best: TourPlace | null = null;
      let bestCombined = -Infinity;

      for (const candidate of topPool) {
        const walkMin = estimateWalkSeconds(cursor, candidate.location, prefs.pace) / 60;
        if (walkMin > 32) continue;
        const projected =
          elapsedMinutes +
          walkMin +
          candidate.suggestedDwellMinutes +
          returnBuffer(candidate.location);
        if (projected > prefs.timeBudgetMinutes + 5 && sequence.length >= 2) continue;

        const q = qualityScore(candidate, origin, maxRadius);
        const stepPenalty = walkMin * 0.19;
        const combined = q - stepPenalty;
        if (combined > bestCombined) {
          bestCombined = combined;
          best = candidate;
        }
      }

      if (best) return best;
    }
    return null;
  };

  for (let slot = 0; slot < desiredPattern.length; slot++) {
    const preferred = desiredPattern[slot];
    const next = pickBestNext(preferred);
    if (!next) break;

    const walkMin = Math.ceil(estimateWalkSeconds(cursor, next.location, prefs.pace) / 60);
    const totalIfAdded =
      elapsedMinutes + walkMin + next.suggestedDwellMinutes + returnBuffer(next.location);

    if (sequence.length >= 2 && totalIfAdded > prefs.timeBudgetMinutes + 5) {
      break;
    }

    pickedIds.add(next.id);
    sequence.push({
      ...next,
      dwellMinutes: next.suggestedDwellMinutes,
    });
    elapsedMinutes += walkMin + next.suggestedDwellMinutes;
    cursor = next.location;
  }

  // Fallback: if strict scoring found fewer than 2 stops, pick the closest quality places
  if (sequence.length === 0) {
    const fallback = eligible
      .slice()
      .sort((a, b) => haversineMeters(origin, a.location) - haversineMeters(origin, b.location))
      .slice(0, Math.min(3, eligible.length));
    for (const p of fallback) {
      sequence.push({ ...p, dwellMinutes: p.suggestedDwellMinutes });
    }
  }

  return orderStopsGreedy(sequence, origin);
}

/**
 * Light nearest-neighbor ordering while keeping a starting landmark first if present.
 */
function orderStopsGreedy(stops: TourStop[], origin: LatLngPoint): TourStop[] {
  if (stops.length <= 2) return stops;
  const remaining = stops.slice();
  const ordered: TourStop[] = [];
  let cursor = origin;

  // Prefer not opening with a cafe if landmarks/viewpoints exist
  const firstIdx = remaining.findIndex((s) => s.category === 'landmark');
  if (firstIdx >= 0) {
    const [first] = remaining.splice(firstIdx, 1);
    ordered.push(first);
    cursor = first.location;
  }

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineMeters(cursor, remaining[i].location);
      const lastCategory = ordered[ordered.length - 1]?.category;
      const cafePenalty =
        lastCategory === 'cafe' && remaining[i].category === 'cafe' ? 450 : 0;
      if (d + cafePenalty < bestDist) {
        bestDist = d + cafePenalty;
        bestIdx = i;
      }
    }
    const [chosen] = remaining.splice(bestIdx, 1);
    ordered.push(chosen);
    cursor = chosen.location;
  }

  return ordered;
}

export function buildScheduledStops(
  stops: TourStop[],
  origin: LatLngPoint,
  prefs: TourPreferences,
  legs: RouteLegInfo[] | null
): {
  scheduled: ScheduledStop[];
  totalWalkMinutes: number;
  totalDwellMinutes: number;
  totalDistanceMeters: number;
  returnWalkMinutes: number;
  returnWalkMeters: number;
  endClock: string;
} {
  let currentMinutes = prefs.startTimeMinutes;
  let totalWalkMinutes = 0;
  let totalDwellMinutes = 0;
  let totalDistanceMeters = 0;
  const scheduled: ScheduledStop[] = [];

  for (let i = 0; i < stops.length; i++) {
    const stop = stops[i];
    const prevPoint = i === 0 ? origin : stops[i - 1].location;
    const leg = legs?.[i];

    const walkMeters = leg ? leg.distanceMeters : estimateWalkMeters(prevPoint, stop.location);
    const walkMinutes = leg
      ? Math.max(1, Math.round(adjustSecondsForPace(leg.durationSeconds, prefs.pace) / 60))
      : Math.max(1, Math.round(estimateWalkSeconds(prevPoint, stop.location, prefs.pace) / 60));

    currentMinutes += walkMinutes;
    const arrivalClock = formatClockTime(currentMinutes);
    currentMinutes += stop.dwellMinutes;
    const departureClock = formatClockTime(currentMinutes);

    totalWalkMinutes += walkMinutes;
    totalDwellMinutes += stop.dwellMinutes;
    totalDistanceMeters += walkMeters;

    scheduled.push({
      ...stop,
      order: i + 1,
      walkFromPrevMinutes: walkMinutes,
      walkFromPrevMeters: walkMeters,
      arrivalClock,
      departureClock,
    });
  }

  let returnWalkMinutes = 0;
  let returnWalkMeters = 0;
  if (prefs.loopToStart && stops.length > 0) {
    const lastStop = stops[stops.length - 1];
    const returnLeg = legs?.[stops.length];
    returnWalkMeters = returnLeg
      ? returnLeg.distanceMeters
      : estimateWalkMeters(lastStop.location, origin);
    returnWalkMinutes = returnLeg
      ? Math.max(1, Math.round(adjustSecondsForPace(returnLeg.durationSeconds, prefs.pace) / 60))
      : Math.max(1, Math.round(estimateWalkSeconds(lastStop.location, origin, prefs.pace) / 60));
    currentMinutes += returnWalkMinutes;
    totalWalkMinutes += returnWalkMinutes;
    totalDistanceMeters += returnWalkMeters;
  }

  return {
    scheduled,
    totalWalkMinutes,
    totalDwellMinutes,
    totalDistanceMeters,
    returnWalkMinutes,
    returnWalkMeters,
    endClock: formatClockTime(currentMinutes),
  };
}

export function buildGoogleMapsWalkingUrl(
  origin: LatLngPoint,
  stops: TourStop[],
  loopToStart: boolean
): string {
  if (stops.length === 0) {
    return `https://www.google.com/maps/search/?api=1&query=${origin.lat},${origin.lng}`;
  }
  const fmt = (pt: LatLngPoint) => `${pt.lat.toFixed(6)},${pt.lng.toFixed(6)}`;
  const dest = loopToStart ? origin : stops[stops.length - 1].location;
  const waypointStops = loopToStart ? stops : stops.slice(0, -1);

  const params = new URLSearchParams({
    api: '1',
    origin: fmt(origin),
    destination: fmt(dest),
    travelmode: 'walking',
  });

  if (waypointStops.length > 0) {
    params.set('waypoints', waypointStops.map((s) => fmt(s.location)).join('|'));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
