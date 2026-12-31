export type StopCategory = 'landmark' | 'cafe' | 'viewpoint';

export type WalkingPace = 'relaxed' | 'steady' | 'brisk';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface TourPlace {
  id: string;
  name: string;
  category: StopCategory;
  location: LatLngPoint;
  address?: string;
  rating?: number | null;
  userRatingCount?: number | null;
  primaryTypeLabel?: string;
  editorialSummary?: string;
  googleMapsURI?: string;
  photoUrl?: string;
  isOpenNow?: boolean | null;
  priceLevel?: string | null;
  weekdayDescriptions?: string[];
  suggestedDwellMinutes: number;
}

export interface TourStop extends TourPlace {
  dwellMinutes: number;
}

export interface TourOrigin {
  label: string;
  location: LatLngPoint;
  placeId?: string;
}

export interface TourPreferences {
  timeBudgetMinutes: number;
  pace: WalkingPace;
  loopToStart: boolean;
  openNowOnly: boolean;
  enabledCategories: Record<StopCategory, boolean>;
  startTimeMinutes: number; // minutes from midnight (e.g. 570 = 09:30)
}

export interface RouteLegInfo {
  fromLabel: string;
  toLabel: string;
  distanceMeters: number;
  durationSeconds: number;
}

export interface ComputedRouteSummary {
  totalDistanceMeters: number;
  totalWalkSeconds: number;
  legs: RouteLegInfo[];
  optimizedOrder?: number[];
  isEstimate?: boolean;
}

export interface ScheduledStop extends TourStop {
  order: number;
  walkFromPrevMinutes: number;
  walkFromPrevMeters: number;
  arrivalClock: string;
  departureClock: string;
}

export interface GroundedPlaceLink {
  name?: string;
  url: string;
  reviewSnippets?: string[];
}

export interface GuideMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  places?: GroundedPlaceLink[];
  error?: boolean;
}

export interface SavedTourRecord {
  id: string;
  title: string;
  savedAt: string;
  origin: TourOrigin;
  preferences: TourPreferences;
  stopRefs: Array<{
    placeId: string;
    category: StopCategory;
    dwellMinutes: number;
  }>;
}
