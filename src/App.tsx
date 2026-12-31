import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  LocateFixed,
  RefreshCw,
} from 'lucide-react';
import { DiscoverPanel } from './components/DiscoverPanel';
import { GuidePanel } from './components/GuidePanel';
import { ItineraryPanel } from './components/ItineraryPanel';
import { PlaceAutocompleteInput } from './components/PlaceAutocompleteInput';
import { SavedToursDrawer } from './components/SavedToursDrawer';
import { TourMap } from './components/TourMap';
import type {
  ComputedRouteSummary,
  GuideMessage,
  LatLngPoint,
  SavedTourRecord,
  StopCategory,
  TourOrigin,
  TourPlace,
  TourPreferences,
  TourStop,
} from './types/tour';
import { fetchNearbyTourPlaces, refreshPlacesByIds } from './utils/placesService';
import { QUOTA_EVENT_NAME } from './utils/quota';
import {
  buildScheduledStops,
  buildWalkableSequence,
  CATEGORY_META,
  formatClockTime,
  formatDurationMinutes,
  getDefaultStartTimeMinutes,
  getSearchRadiusForBudget,
  PACE_LABELS,
  STARTING_AREAS,
} from './utils/tourSequencer';

type WorkspaceTab = 'itinerary' | 'discover' | 'guide';

const SAVED_TOURS_KEY = 'stroll_saved_tours_v1';
const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

function loadSavedTours(): SavedTourRecord[] {
  try {
    const raw = localStorage.getItem(SAVED_TOURS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedTourRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const DEFAULT_PREFERENCES: TourPreferences = {
  timeBudgetMinutes: 210, // 3.5 hr classic half-day stroll
  pace: 'steady',
  loopToStart: true,
  openNowOnly: false,
  enabledCategories: {
    landmark: true,
    cafe: true,
    viewpoint: true,
  },
  startTimeMinutes: getDefaultStartTimeMinutes(),
};

const BUDGET_PRESETS = [
  { label: '2 hr', minutes: 120 },
  { label: '3 hr', minutes: 180 },
  { label: '4 hr', minutes: 240 },
  { label: '5 hr', minutes: 300 },
];

function TourWorkspace() {
  const placesLib = useMapsLibrary('places');

  const [tab, setTab] = useState<WorkspaceTab>('itinerary');
  const [controlsOpen, setControlsOpen] = useState(true);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);

  const [origin, setOrigin] = useState<TourOrigin>({
    label: STARTING_AREAS[0].label,
    location: STARTING_AREAS[0].location,
  });
  const [preferences, setPreferences] = useState<TourPreferences>(DEFAULT_PREFERENCES);
  const [pickMode, setPickMode] = useState(false);
  const [locating, setLocating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [allPlaces, setAllPlaces] = useState<TourPlace[]>([]);
  const [stops, setStops] = useState<TourStop[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);

  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [optimizeRequestVersion, setOptimizeRequestVersion] = useState(0);

  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [hoveredStopId, setHoveredStopId] = useState<string | null>(null);

  const [guideMessages, setGuideMessages] = useState<GuideMessage[]>([]);
  const [savedTours, setSavedTours] = useState<SavedTourRecord[]>(() => loadSavedTours());
  const [searchRefreshNonce, setSearchRefreshNonce] = useState(0);

  const lastFetchedKeyRef = useRef<string>('');
  const pendingSavedStopsRef = useRef<SavedTourRecord['stopRefs'] | null>(null);
  const preferencesRef = useRef(preferences);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    preferencesRef.current = preferences;
  }, [preferences]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const searchRadius = getSearchRadiusForBudget(preferences.timeBudgetMinutes);
  // Bucket radius so sliding budget smoothly doesn't spam Places API
  const radiusBucket = searchRadius <= 1200 ? 1200 : searchRadius <= 2100 ? 2100 : 2600;
  const searchKey = `${origin.location.lat.toFixed(4)},${origin.location.lng.toFixed(4)}|r:${radiusBucket}|n:${searchRefreshNonce}`;

  useEffect(() => {
    if (!placesLib) return;
    if (lastFetchedKeyRef.current === searchKey) return;

    let cancelled = false;
    setLoadingPlaces(true);
    setPlacesError(null);

    void fetchNearbyTourPlaces(placesLib, origin.location, radiusBucket)
      .then((places) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = searchKey;
        setAllPlaces(places);
        setLoadingPlaces(false);

        if (pendingSavedStopsRef.current) {
          const savedRefs = pendingSavedStopsRef.current;
          pendingSavedStopsRef.current = null;
          void refreshPlacesByIds(placesLib, savedRefs).then((refreshed) => {
            if (cancelled) return;
            const byId: Record<string, TourPlace> = {};
            for (const p of places) byId[p.id] = p;
            for (const p of refreshed) byId[p.id] = p;
            const restored: TourStop[] = [];
            for (const ref of savedRefs) {
              const found = byId[ref.placeId];
              if (found) {
                restored.push({ ...found, dwellMinutes: ref.dwellMinutes });
              }
            }
            setStops(restored);
            setRouteSummary(null);
          });
        } else {
          const nextStops = buildWalkableSequence(
            places,
            origin.location,
            preferencesRef.current
          );
          setStops(nextStops);
          setRouteSummary(null);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = searchKey;
        setLoadingPlaces(false);
        setPlacesError(
          err instanceof Error
            ? err.message
            : 'Unable to load nearby landmarks, cafes, and viewpoints.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, searchKey, origin.location.lat, origin.location.lng, radiusBucket]);

  const schedule = useMemo(
    () =>
      buildScheduledStops(
        stops,
        origin.location,
        preferences,
        routeSummary?.legs ?? null
      ),
    [stops, origin.location, preferences, routeSummary?.legs]
  );

  const activeStopIds = useMemo(() => new Set(stops.map((s) => s.id)), [stops]);

  const handleSelectOrigin = useCallback(
    (nextOrigin: TourOrigin) => {
      setOrigin(nextOrigin);
      setPickMode(false);
      setSelectedStopId(null);
      setRouteSummary(null);
      setGuideMessages([]);
      setTab('itinerary');
      showToast(`Starting from ${nextOrigin.label}`);
    },
    [showToast]
  );

  const handlePickOriginOnMap = useCallback(
    (location: LatLngPoint) => {
      handleSelectOrigin({
        label: `Pinned start (${location.lat.toFixed(4)}, ${location.lng.toFixed(4)})`,
        location,
      });
    },
    [handleSelectOrigin]
  );

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      showToast('Location access is unavailable in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        handleSelectOrigin({
          label: 'Current location',
          location: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        });
      },
      () => {
        setLocating(false);
        showToast('Unable to read your location. Search or click the map instead.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleRebuildSequence = useCallback(
    (customPrefs?: TourPreferences) => {
      const targetPrefs = customPrefs ?? preferences;
      const nextStops = buildWalkableSequence(allPlaces, origin.location, targetPrefs);
      setStops(nextStops);
      setSelectedStopId(null);
      setRouteSummary(null);
      if (nextStops.length > 0) {
        showToast(`Sequenced ${nextStops.length} stops for ${formatDurationMinutes(targetPrefs.timeBudgetMinutes)}`);
      }
    },
    [allPlaces, origin.location, preferences, showToast]
  );

  const updatePreferences = (patch: Partial<TourPreferences>, resequence = true) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      if (resequence && allPlaces.length > 0) {
        const nextStops = buildWalkableSequence(allPlaces, origin.location, next);
        setStops(nextStops);
        setRouteSummary(null);
      }
      return next;
    });
  };

  const handleToggleCategory = (cat: StopCategory) => {
    setPreferences((prev) => {
      const enabled = { ...prev.enabledCategories, [cat]: !prev.enabledCategories[cat] };
      if (!enabled.landmark && !enabled.cafe && !enabled.viewpoint) {
        showToast('Keep at least one category selected.');
        return prev;
      }
      const next = { ...prev, enabledCategories: enabled };
      if (allPlaces.length > 0) {
        setStops(buildWalkableSequence(allPlaces, origin.location, next));
        setRouteSummary(null);
      }
      return next;
    });
  };

  const handleMoveStop = (index: number, direction: -1 | 1) => {
    setStops((prev) => {
      const nextIdx = index + direction;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = prev.slice();
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
    setRouteSummary(null);
  };

  const handleChangeDwell = (id: string, delta: number) => {
    setStops((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, dwellMinutes: Math.min(120, Math.max(10, s.dwellMinutes + delta)) }
          : s
      )
    );
  };

  const handleRemoveStop = (id: string) => {
    setStops((prev) => prev.filter((s) => s.id !== id));
    setRouteSummary(null);
  };

  const handleAddPlace = (place: TourPlace) => {
    if (activeStopIds.has(place.id)) return;
    setStops((prev) => [...prev, { ...place, dwellMinutes: place.suggestedDwellMinutes }]);
    setRouteSummary(null);
    setSelectedStopId(place.id);
    showToast(`Added ${place.name}`);
  };

  const handleTrimToFit = () => {
    setStops((prev) => {
      if (prev.length <= 1) return prev;
      const copy = prev.slice();
      while (copy.length > 1) {
        copy.pop();
        const check = buildScheduledStops(copy, origin.location, preferences, null);
        if (check.totalWalkMinutes + check.totalDwellMinutes <= preferences.timeBudgetMinutes) {
          break;
        }
      }
      return copy;
    });
    setRouteSummary(null);
    showToast('Trimmed route to fit your time budget');
  };

  const handleOptimizeOrder = () => {
    if (stops.length < 3) return;
    setOptimizeRequestVersion((v) => v + 1);
    showToast('Optimizing walking order…');
  };

  const handleOptimizedIndices = useCallback(
    (indices: number[]) => {
      setStops((prev) => {
        if (preferences.loopToStart) {
          if (indices.length !== prev.length) return prev;
          return indices.map((idx) => prev[idx]).filter(Boolean);
        }
        // Point-to-point keeps the final destination fixed and optimizes intermediates
        const intermediates = prev.slice(0, -1);
        const last = prev[prev.length - 1];
        if (indices.length !== intermediates.length) return prev;
        return [...indices.map((idx) => intermediates[idx]).filter(Boolean), last];
      });
      showToast('Reordered stops for a shorter walk');
    },
    [preferences.loopToStart, showToast]
  );

  const handleSaveTour = () => {
    if (stops.length === 0) return;
    const record: SavedTourRecord = {
      id: `tour-${Date.now()}`,
      title: `${origin.label} · ${formatDurationMinutes(preferences.timeBudgetMinutes)}`,
      savedAt: new Date().toISOString(),
      origin,
      preferences,
      stopRefs: stops.map((s) => ({
        placeId: s.id,
        category: s.category,
        dwellMinutes: s.dwellMinutes,
      })),
    };
    const next = [record, ...savedTours].slice(0, 20);
    setSavedTours(next);
    try {
      localStorage.setItem(SAVED_TOURS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    showToast('Saved tour to this browser');
  };

  const handleLoadSavedTour = (record: SavedTourRecord) => {
    pendingSavedStopsRef.current = record.stopRefs;
    setPreferences(record.preferences);
    setOrigin(record.origin);
    setRouteSummary(null);
    setTab('itinerary');
    setSearchRefreshNonce((n) => n + 1);
    showToast(`Loading ${record.title}…`);
  };

  const handleDeleteSavedTour = (id: string) => {
    const next = savedTours.filter((t) => t.id !== id);
    setSavedTours(next);
    try {
      localStorage.setItem(SAVED_TOURS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#F6F7F8]">
      {/* Top Bar — Strict 3-zone contract */}
      <header className="h-14 shrink-0 px-5 lg:px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-8 z-30">
        {/* Zone 1: Single-element Brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setTab('itinerary');
          }}
          className="font-display text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Stroll
        </a>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium">
          {(
            [
              { id: 'itinerary', label: 'Itinerary' },
              { id: 'discover', label: 'Discover' },
              { id: 'guide', label: 'Guide' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'border-[#0F4C5C] text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSavedDrawerOpen(true)}
            className="hidden sm:inline-block py-1 border-b-2 border-transparent text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            Saved{savedTours.length > 0 ? ` (${savedTours.length})` : ''}
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => handleRebuildSequence()}
            disabled={loadingPlaces || allPlaces.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3945] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingPlaces ? 'animate-spin' : ''}`} />
            Rebuild tour
          </button>
        </div>
      </header>

      {/* Main Split-Pane Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left Planner Sidebar */}
        <aside className="w-full lg:w-[440px] lg:shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0 max-h-[55vh] lg:max-h-none">
          {/* Collapsible Tour Setup Controls */}
          <div className="border-b border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setControlsOpen((o) => !o)}
              className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {origin.label}
                </p>
                <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {formatDurationMinutes(preferences.timeBudgetMinutes)} ·{' '}
                  {PACE_LABELS[preferences.pace].label} ·{' '}
                  {formatClockTime(preferences.startTimeMinutes)}
                </p>
              </div>
              {controlsOpen ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {controlsOpen && (
              <div className="px-5 pb-4 space-y-3.5 border-t border-slate-100 pt-3">
                {/* Starting location autocomplete + actions */}
                <div className="space-y-2">
                  <PlaceAutocompleteInput onSelectOrigin={handleSelectOrigin} />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleUseMyLocation}
                      disabled={locating}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <LocateFixed className="w-3 h-3" />
                      {locating ? 'Locating…' : 'My location'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickMode((m) => !m)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                        pickMode
                          ? 'border-[#0F4C5C] bg-[#0F4C5C] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Crosshair className="w-3 h-3" />
                      {pickMode ? 'Click map…' : 'Pick on map'}
                    </button>
                  </div>

                  {/* Quick starting city coordinates (fetches live Google Maps places) */}
                  <div className="flex items-center gap-2 overflow-x-auto thin-scroll pb-0.5 text-[11px] text-slate-500">
                    <span className="shrink-0 text-slate-400">Try:</span>
                    {STARTING_AREAS.map((area) => (
                      <button
                        key={area.id}
                        type="button"
                        onClick={() => handleSelectOrigin(area)}
                        className={`shrink-0 hover:text-[#0F4C5C] transition-colors whitespace-nowrap ${
                          origin.label === area.label
                            ? 'text-[#0F4C5C] font-semibold underline underline-offset-4'
                            : ''
                        }`}
                      >
                        {area.label.split(' · ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Time Budget */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-700">Available time</span>
                    <span className="font-mono tabular-nums text-slate-900 font-semibold">
                      {formatDurationMinutes(preferences.timeBudgetMinutes)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {BUDGET_PRESETS.map((preset) => (
                      <button
                        key={preset.minutes}
                        type="button"
                        onClick={() => updatePreferences({ timeBudgetMinutes: preset.minutes })}
                        className={`flex-1 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          preferences.timeBudgetMinutes === preset.minutes
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={90}
                    max={300}
                    step={15}
                    value={preferences.timeBudgetMinutes}
                    onChange={(e) =>
                      updatePreferences({ timeBudgetMinutes: Number(e.target.value) })
                    }
                    aria-label="Adjust available tour time in minutes"
                    className="w-full accent-[#0F4C5C] h-1.5 bg-slate-200 rounded-lg cursor-pointer"
                  />
                </div>

                {/* Pace & Start Time row */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-slate-700">
                      Walking pace
                    </label>
                    <select
                      value={preferences.pace}
                      onChange={(e) =>
                        updatePreferences(
                          { pace: e.target.value as TourPreferences['pace'] },
                          false
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 focus:border-[#0F4C5C] focus:outline-none"
                    >
                      {(['relaxed', 'steady', 'brisk'] as const).map((p) => (
                        <option key={p} value={p}>
                          {PACE_LABELS[p].label} ({PACE_LABELS[p].detail})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-slate-700">
                      Start time
                    </label>
                    <input
                      type="time"
                      value={`${String(Math.floor(preferences.startTimeMinutes / 60)).padStart(
                        2,
                        '0'
                      )}:${String(preferences.startTimeMinutes % 60).padStart(2, '0')}`}
                      onChange={(e) => {
                        const [hh, mm] = e.target.value.split(':').map(Number);
                        if (Number.isFinite(hh) && Number.isFinite(mm)) {
                          updatePreferences({ startTimeMinutes: hh * 60 + mm }, false);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 bg-white text-slate-900 focus:border-[#0F4C5C] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Category toggles & route flags */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    {(['landmark', 'cafe', 'viewpoint'] as const).map((cat) => {
                      const active = preferences.enabledCategories[cat];
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleToggleCategory(cat)}
                          className={`px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'border-slate-800 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {CATEGORY_META[cat].plural}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-slate-600">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={preferences.openNowOnly}
                        onChange={(e) =>
                          updatePreferences({ openNowOnly: e.target.checked })
                        }
                        className="accent-[#0F4C5C] rounded"
                      />
                      Open now
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={preferences.loopToStart}
                        onChange={(e) =>
                          updatePreferences({ loopToStart: e.target.checked }, false)
                        }
                        className="accent-[#0F4C5C] rounded"
                      />
                      Loop
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Active Sidebar Tab Content */}
          <div className="flex-1 min-h-0 overflow-y-auto thin-scroll">
            {tab === 'itinerary' && (
              <ItineraryPanel
                origin={origin}
                preferences={preferences}
                scheduledStops={schedule.scheduled}
                totalWalkMinutes={schedule.totalWalkMinutes}
                totalDwellMinutes={schedule.totalDwellMinutes}
                totalDistanceMeters={schedule.totalDistanceMeters}
                returnWalkMinutes={schedule.returnWalkMinutes}
                returnWalkMeters={schedule.returnWalkMeters}
                endClock={schedule.endClock}
                selectedStopId={selectedStopId}
                hoveredStopId={hoveredStopId}
                loadingPlaces={loadingPlaces}
                placesError={placesError}
                routeError={routeError}
                onSelectStop={setSelectedStopId}
                onHoverStop={setHoveredStopId}
                onMoveStop={handleMoveStop}
                onChangeDwell={handleChangeDwell}
                onRemoveStop={handleRemoveStop}
                onOptimizeOrder={handleOptimizeOrder}
                onTrimToFit={handleTrimToFit}
                onSaveTour={handleSaveTour}
                onOpenDiscover={() => setTab('discover')}
                onRetryPlaces={() => setSearchRefreshNonce((n) => n + 1)}
              />
            )}

            {tab === 'discover' && (
              <DiscoverPanel
                origin={origin}
                allPlaces={allPlaces}
                activeStopIds={activeStopIds}
                loadingPlaces={loadingPlaces}
                onAddPlace={handleAddPlace}
                onSelectStop={setSelectedStopId}
                onRefreshSearch={() => setSearchRefreshNonce((n) => n + 1)}
              />
            )}

            {tab === 'guide' && (
              <GuidePanel
                origin={origin}
                preferences={preferences}
                scheduledStops={schedule.scheduled}
                messages={guideMessages}
                onAppendMessage={(msg) => setGuideMessages((prev) => [...prev, msg])}
              />
            )}
          </div>
        </aside>

        {/* Full-Height Interactive Google Map Canvas */}
        <main className="flex-1 min-h-[380px] lg:min-h-0 relative">
          <TourMap
            origin={origin}
            scheduledStops={schedule.scheduled}
            discoverPlaces={allPlaces}
            loopToStart={preferences.loopToStart}
            selectedStopId={selectedStopId}
            hoveredStopId={hoveredStopId}
            pickMode={pickMode}
            optimizeRequestVersion={optimizeRequestVersion}
            onSelectStop={setSelectedStopId}
            onHoverStop={setHoveredStopId}
            onAddPlace={handleAddPlace}
            onRemoveStop={handleRemoveStop}
            onPickOrigin={handlePickOriginOnMap}
            onRouteComputed={setRouteSummary}
            onRouteError={setRouteError}
            onOptimizedIndices={handleOptimizedIndices}
          />

          {/* Compact non-blocking toast confirmation */}
          {toast && (
            <div className="absolute bottom-5 right-5 z-20 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium shadow-md">
              {toast}
            </div>
          )}
        </main>
      </div>

      <SavedToursDrawer
        open={savedDrawerOpen}
        tours={savedTours}
        onClose={() => setSavedDrawerOpen(false)}
        onLoad={handleLoadSavedTour}
        onDelete={handleDeleteSavedTour}
      />
    </div>
  );
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener(QUOTA_EVENT_NAME, onQuota);
    return () => window.removeEventListener(QUOTA_EVENT_NAME, onQuota);
  }, []);

  if (!MAPS_API_KEY) {
    return (
      <div className="h-full flex items-center justify-center bg-[#F6F7F8] p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-2">
          <h1 className="font-display text-2xl font-semibold text-slate-900">Stroll</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Google Maps Platform is not configured yet for this workspace. Enable Google Maps in Settings to load live maps, nearby stops, and walking routes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="flex-1 min-h-0">
        <APIProvider apiKey={MAPS_API_KEY} language="en">
          <TourWorkspace />
        </APIProvider>
      </div>
    </div>
  );
}
