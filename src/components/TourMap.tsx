import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, Plus, Star, Trash2 } from 'lucide-react';
import type {
  ComputedRouteSummary,
  LatLngPoint,
  ScheduledStop,
  TourOrigin,
  TourPlace,
} from '../types/tour';
import { CATEGORY_META, formatDistance, formatDurationMinutes } from '../utils/tourSequencer';
import { emitGmpQuotaExceeded, isQuotaError } from '../utils/quota';

interface TourMapProps {
  origin: TourOrigin;
  scheduledStops: ScheduledStop[];
  discoverPlaces: TourPlace[];
  loopToStart: boolean;
  selectedStopId: string | null;
  hoveredStopId: string | null;
  pickMode: boolean;
  optimizeRequestVersion: number;
  onSelectStop: (id: string | null) => void;
  onHoverStop: (id: string | null) => void;
  onAddPlace: (place: TourPlace) => void;
  onRemoveStop: (id: string) => void;
  onPickOrigin: (location: LatLngPoint) => void;
  onRouteComputed: (summary: ComputedRouteSummary | null) => void;
  onRouteError: (message: string | null) => void;
  onOptimizedIndices: (indices: number[]) => void;
}

function getDistanceSafe(meters: number | undefined): number {
  return typeof meters === 'number' && Number.isFinite(meters) ? meters : 0;
}

/**
 * Handles modern `Route.computeRoutes()` calls (no legacy DirectionsService!),
 * draws polylines stored strictly in `useRef`, and fits bounds smoothly.
 */
function RouteLayer({
  origin,
  stops,
  loopToStart,
  optimizeRequestVersion,
  onRouteComputed,
  onRouteError,
  onOptimizedIndices,
}: {
  origin: LatLngPoint;
  stops: ScheduledStop[];
  loopToStart: boolean;
  optimizeRequestVersion: number;
  onRouteComputed: (summary: ComputedRouteSummary | null) => void;
  onRouteError: (message: string | null) => void;
  onOptimizedIndices: (indices: number[]) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const coreLib = useMapsLibrary('core');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string>('');
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const lastOptimizeVersionRef = useRef<number>(optimizeRequestVersion);

  const callbacksRef = useRef({ onRouteComputed, onRouteError, onOptimizedIndices });
  useEffect(() => {
    callbacksRef.current = { onRouteComputed, onRouteError, onOptimizedIndices };
  }, [onRouteComputed, onRouteError, onOptimizedIndices]);

  // Serialize route inputs into primitive strings for safe useEffect deps
  const originKey = `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}`;
  const stopsKey = stops.map((s) => `${s.id}:${s.location.lat.toFixed(5)},${s.location.lng.toFixed(5)}`).join('|');
  const requestKey = `${originKey}=>${stopsKey}|loop:${loopToStart}|opt:${optimizeRequestVersion}`;

  const clearPolylines = () => {
    for (const poly of polylinesRef.current) {
      poly.setMap(null);
    }
    polylinesRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearPolylines();
    };
  }, []);

  useEffect(() => {
    if (!map || !routesLib || !coreLib) return;

    if (stops.length === 0) {
      clearPolylines();
      lastFetchedKeyRef.current = requestKey;
      callbacksRef.current.onRouteComputed(null);
      callbacksRef.current.onRouteError(null);
      map.panTo(origin);
      return;
    }

    if (lastFetchedKeyRef.current === requestKey) {
      return;
    }

    const shouldOptimize =
      optimizeRequestVersion > lastOptimizeVersionRef.current && stops.length >= 3;
    lastOptimizeVersionRef.current = optimizeRequestVersion;

    // For a loop, all stops are intermediates; otherwise last stop is destination
    const destination = loopToStart ? origin : stops[stops.length - 1].location;
    const intermediateStops = loopToStart ? stops : stops.slice(0, -1);

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin,
      destination,
      intermediates: intermediateStops.map((s) => ({
        location: s.location,
      })),
      travelMode: 'WALKING',
      optimizeWaypointOrder: shouldOptimize,
      fields: shouldOptimize
        ? [
            'path',
            'legs',
            'distanceMeters',
            'durationMillis',
            'viewport',
            'optimizedIntermediateWaypointIndices',
          ]
        : ['path', 'legs', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    let cancelled = false;

    const run = async () => {
      try {
        const { routes } = await routesLib.Route.computeRoutes(request);
        if (cancelled) return;

        lastFetchedKeyRef.current = requestKey;
        const route = routes?.[0];
        if (!route) {
          clearPolylines();
          callbacksRef.current.onRouteComputed(null);
          callbacksRef.current.onRouteError('No walking route found for this sequence.');
          return;
        }

        clearPolylines();

        const created = route.createPolylines({
          polylineOptions: {
            strokeColor: '#0F4C5C',
            strokeOpacity: 0.88,
            strokeWeight: 5,
          },
        });

        for (const p of created) {
          p.setMap(map);
        }
        polylinesRef.current = created;

        if (route.viewport) {
          map.fitBounds(route.viewport, { top: 64, right: 48, bottom: 64, left: 48 });
        } else if (route.path && route.path.length > 0) {
          const bounds = new coreLib.LatLngBounds();
          for (const pt of route.path) {
            bounds.extend({ lat: pt.lat, lng: pt.lng });
          }
          map.fitBounds(bounds, { top: 64, right: 48, bottom: 64, left: 48 });
        }

        const legs = (route.legs ?? []).map((leg, idx) => ({
          fromLabel: idx === 0 ? 'Start' : stops[idx - 1]?.name ?? `Stop ${idx}`,
          toLabel:
            idx < stops.length ? stops[idx]?.name ?? `Stop ${idx + 1}` : 'Return to Start',
          distanceMeters: getDistanceSafe(leg.distanceMeters),
          durationSeconds:
            typeof leg.durationMillis === 'number'
              ? Math.max(60, Math.round(leg.durationMillis / 1000))
              : 300,
        }));

        const summary: ComputedRouteSummary = {
          totalDistanceMeters: getDistanceSafe(route.distanceMeters),
          totalWalkSeconds:
            typeof route.durationMillis === 'number'
              ? Math.round(route.durationMillis / 1000)
              : legs.reduce((acc, l) => acc + l.durationSeconds, 0),
          legs,
          optimizedOrder: route.optimizedIntermediateWaypointIndices,
          isEstimate: false,
        };

        callbacksRef.current.onRouteError(null);
        callbacksRef.current.onRouteComputed(summary);

        if (
          shouldOptimize &&
          route.optimizedIntermediateWaypointIndices &&
          route.optimizedIntermediateWaypointIndices.length > 0
        ) {
          callbacksRef.current.onOptimizedIndices(route.optimizedIntermediateWaypointIndices);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        clearPolylines();
        if (isQuotaError(err)) {
          emitGmpQuotaExceeded();
        }
        console.error('Route.computeRoutes failed:', err);
        callbacksRef.current.onRouteComputed(null);
        callbacksRef.current.onRouteError(
          'Live walking path unavailable — showing straight-line estimates.'
        );
      } finally {
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
      }
    };

    if (inFlightRef.current?.key === requestKey) {
      void inFlightRef.current.promise;
    } else {
      const promise = run();
      inFlightRef.current = { key: requestKey, promise };
    }

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, coreLib, requestKey, originKey, stopsKey, loopToStart, optimizeRequestVersion]);

  return null;
}

/**
 * Smoothly pans to a selected stop when clicked in the sidebar timeline.
 */
function CameraController({
  selectedStop,
  origin,
  stopsCount,
}: {
  selectedStop: ScheduledStop | TourPlace | null;
  origin: LatLngPoint;
  stopsCount: number;
}) {
  const map = useMap();
  const prevOriginKey = useRef(`${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}`);

  useEffect(() => {
    if (!map) return;
    if (selectedStop) {
      map.panTo(selectedStop.location);
    }
  }, [map, selectedStop]);

  useEffect(() => {
    if (!map) return;
    const key = `${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}`;
    if (key !== prevOriginKey.current && stopsCount === 0) {
      prevOriginKey.current = key;
      map.panTo(origin);
      map.setZoom(14);
    }
  }, [map, origin, stopsCount]);

  return null;
}

function PhotoFrame({ place }: { place: TourPlace }) {
  const [failed, setFailed] = useState(false);

  if (!place.photoUrl || failed) {
    return (
      <div className="w-full h-24 rounded-md bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center text-slate-400">
        <MapPin className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={place.photoUrl}
      alt={place.name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-28 object-cover rounded-md bg-slate-100"
    />
  );
}

export function TourMap({
  origin,
  scheduledStops,
  discoverPlaces,
  loopToStart,
  selectedStopId,
  hoveredStopId,
  pickMode,
  optimizeRequestVersion,
  onSelectStop,
  onHoverStop,
  onAddPlace,
  onRemoveStop,
  onPickOrigin,
  onRouteComputed,
  onRouteError,
  onOptimizedIndices,
}: TourMapProps) {
  const selectedInTour = scheduledStops.find((s) => s.id === selectedStopId) ?? null;
  const selectedInDiscover = discoverPlaces.find((p) => p.id === selectedStopId) ?? null;
  const activePlace = selectedInTour ?? selectedInDiscover;

  const stopIdSet = new Set(scheduledStops.map((s) => s.id));
  const extraPlaces = discoverPlaces.filter((p) => !stopIdSet.has(p.id)).slice(0, 14);

  const handleMapClick = (e: MapMouseEvent) => {
    if (pickMode && e.detail.latLng) {
      onPickOrigin({ lat: e.detail.latLng.lat, lng: e.detail.latLng.lng });
      return;
    }
    onSelectStop(null);
  };

  return (
    <div className={`relative w-full h-full ${pickMode ? 'cursor-crosshair' : ''}`}>
      <GoogleMap
        defaultCenter={origin.location}
        defaultZoom={14}
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        gestureHandling="greedy"
        disableDefaultUI={true}
        zoomControl={true}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        clickableIcons={false}
        onClick={handleMapClick}
        className="w-full h-full"
      >
        <RouteLayer
          origin={origin.location}
          stops={scheduledStops}
          loopToStart={loopToStart}
          optimizeRequestVersion={optimizeRequestVersion}
          onRouteComputed={onRouteComputed}
          onRouteError={onRouteError}
          onOptimizedIndices={onOptimizedIndices}
        />

        <CameraController
          selectedStop={activePlace}
          origin={origin.location}
          stopsCount={scheduledStops.length}
        />

        {/* Origin Marker */}
        <AdvancedMarker position={origin.location} zIndex={50} title={`Start: ${origin.label}`}>
          <div className="flex flex-col items-center">
            <div className="w-8 h-8 rounded-full bg-slate-900 text-white border-2 border-white shadow-md flex items-center justify-center text-xs font-semibold">
              S
            </div>
            <div className="mt-1 px-2 py-0.5 rounded bg-slate-900/90 text-white text-[11px] font-medium whitespace-nowrap shadow-sm">
              Start
            </div>
          </div>
        </AdvancedMarker>

        {/* Secondary nearby discover markers (unselected) */}
        {extraPlaces.map((place) => {
          const meta = CATEGORY_META[place.category];
          const isSelected = selectedStopId === place.id;
          return (
            <AdvancedMarker
              key={place.id}
              position={place.location}
              zIndex={isSelected ? 40 : 10}
              title={place.name}
              onClick={() => onSelectStop(place.id)}
            >
              <button
                type="button"
                aria-label={`Preview ${place.name}`}
                className={`w-4 h-4 rounded-full border-2 border-white shadow-sm transition-transform duration-150 ${
                  isSelected ? 'scale-125' : 'opacity-75 hover:opacity-100 hover:scale-125'
                }`}
                style={{ backgroundColor: meta.pinBg }}
              />
            </AdvancedMarker>
          );
        })}

        {/* Active Sequenced Stop Markers */}
        {scheduledStops.map((stop) => {
          const meta = CATEGORY_META[stop.category];
          const isHighlighted = selectedStopId === stop.id || hoveredStopId === stop.id;
          return (
            <AdvancedMarker
              key={stop.id}
              position={stop.location}
              zIndex={isHighlighted ? 60 : 30 + (20 - stop.order)}
              title={`${stop.order}. ${stop.name}`}
              onClick={() => onSelectStop(stop.id)}
            >
              <button
                type="button"
                onMouseEnter={() => onHoverStop(stop.id)}
                onMouseLeave={() => onHoverStop(null)}
                className={`w-9 h-9 rounded-full text-white border-2 border-white shadow-md flex items-center justify-center font-mono text-sm font-semibold tabular-nums transition-transform duration-150 ${
                  isHighlighted ? 'scale-125 ring-4 ring-slate-900/15' : 'hover:scale-110'
                }`}
                style={{ backgroundColor: meta.pinBg }}
              >
                {stop.order}
              </button>
            </AdvancedMarker>
          );
        })}

        {/* InfoWindow for selected stop or nearby discovery place */}
        {activePlace && (
          <InfoWindow
            position={activePlace.location}
            pixelOffset={[0, -34]}
            maxWidth={280}
            onCloseClick={() => onSelectStop(null)}
          >
            <div className="w-[248px] text-slate-900 font-sans">
              <PhotoFrame place={activePlace} />
              <div className="pt-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <span className={CATEGORY_META[activePlace.category].textClass}>
                    {CATEGORY_META[activePlace.category].label}
                  </span>
                  {selectedInTour && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">Stop {selectedInTour.order}</span>
                    </>
                  )}
                  {typeof activePlace.rating === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 tabular-nums text-slate-700">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        {activePlace.rating.toFixed(1)}
                      </span>
                    </>
                  )}
                </div>

                <h3 className="text-sm font-semibold leading-snug text-slate-900">
                  {activePlace.name}
                </h3>

                {activePlace.address && (
                  <p className="text-xs text-slate-500 leading-snug line-clamp-2">
                    {activePlace.address}
                  </p>
                )}

                {selectedInTour && (
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    {selectedInTour.arrivalClock} – {selectedInTour.departureClock} ·{' '}
                    {formatDurationMinutes(selectedInTour.dwellMinutes)} stop
                  </p>
                )}

                {selectedInTour && (
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {formatDurationMinutes(selectedInTour.walkFromPrevMinutes)} walk (
                    {formatDistance(selectedInTour.walkFromPrevMeters)}) from previous
                  </p>
                )}

                <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-100">
                  {activePlace.googleMapsURI ? (
                    <a
                      href={activePlace.googleMapsURI}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C5C] hover:underline whitespace-nowrap"
                    >
                      Google Maps
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span />
                  )}

                  {selectedInTour ? (
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveStop(selectedInTour.id);
                        onSelectStop(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAddPlace(activePlace)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3945] whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      Add stop
                    </button>
                  )}
                </div>
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>

      {/* Pick-on-map subtle hint overlay */}
      {pickMode && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium shadow-md whitespace-nowrap">
          Click anywhere on the map to set your starting point
        </div>
      )}

      {/* Subtle Map Legend */}
      <div className="hidden sm:flex absolute bottom-5 left-5 z-10 items-center gap-4 px-3.5 py-2 rounded-lg bg-white/95 border border-slate-200 shadow-sm text-xs text-slate-600">
        {(['landmark', 'cafe', 'viewpoint'] as const).map((cat) => (
          <span key={cat} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: CATEGORY_META[cat].pinBg }}
              aria-hidden="true"
            />
            {CATEGORY_META[cat].plural}
          </span>
        ))}
      </div>
    </div>
  );
}
