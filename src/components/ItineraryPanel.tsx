import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ExternalLink,
  Footprints,
  Minus,
  Navigation,
  Plus,
  Route,
  Scissors,
  Trash2,
} from 'lucide-react';
import type { ScheduledStop, TourOrigin, TourPreferences } from '../types/tour';
import {
  buildGoogleMapsWalkingUrl,
  CATEGORY_META,
  formatClockTime,
  formatDistance,
  formatDurationMinutes,
} from '../utils/tourSequencer';

interface ItineraryPanelProps {
  origin: TourOrigin;
  preferences: TourPreferences;
  scheduledStops: ScheduledStop[];
  totalWalkMinutes: number;
  totalDwellMinutes: number;
  totalDistanceMeters: number;
  returnWalkMinutes: number;
  returnWalkMeters: number;
  endClock: string;
  selectedStopId: string | null;
  hoveredStopId: string | null;
  loadingPlaces: boolean;
  placesError: string | null;
  routeError: string | null;
  onSelectStop: (id: string | null) => void;
  onHoverStop: (id: string | null) => void;
  onMoveStop: (index: number, direction: -1 | 1) => void;
  onChangeDwell: (id: string, deltaMinutes: number) => void;
  onRemoveStop: (id: string) => void;
  onOptimizeOrder: () => void;
  onTrimToFit: () => void;
  onSaveTour: () => void;
  onOpenDiscover: () => void;
  onRetryPlaces: () => void;
}

export function ItineraryPanel({
  origin,
  preferences,
  scheduledStops,
  totalWalkMinutes,
  totalDwellMinutes,
  totalDistanceMeters,
  returnWalkMinutes,
  returnWalkMeters,
  endClock,
  selectedStopId,
  hoveredStopId,
  loadingPlaces,
  placesError,
  routeError,
  onSelectStop,
  onHoverStop,
  onMoveStop,
  onChangeDwell,
  onRemoveStop,
  onOptimizeOrder,
  onTrimToFit,
  onSaveTour,
  onOpenDiscover,
  onRetryPlaces,
}: ItineraryPanelProps) {
  const totalMinutes = totalWalkMinutes + totalDwellMinutes;
  const budget = preferences.timeBudgetMinutes;
  const remaining = budget - totalMinutes;
  const isOver = remaining < 0;
  const walkPct = budget > 0 ? Math.min(100, (totalWalkMinutes / budget) * 100) : 0;
  const dwellPct = budget > 0 ? Math.min(100 - walkPct, (totalDwellMinutes / budget) * 100) : 0;

  const googleMapsUrl = buildGoogleMapsWalkingUrl(
    origin.location,
    scheduledStops,
    preferences.loopToStart
  );

  if (loadingPlaces) {
    return (
      <div className="p-5 space-y-4">
        <div className="h-16 rounded-lg bg-slate-100 animate-pulse" />
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="space-y-2 py-3 border-b border-slate-100">
            <div className="h-3 w-24 rounded bg-slate-100 animate-pulse" />
            <div className="h-4 w-3/4 rounded bg-slate-100 animate-pulse" />
            <div className="h-3 w-1/2 rounded bg-slate-100 animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  if (placesError) {
    return (
      <div className="p-6 text-center space-y-3">
        <p className="text-sm font-medium text-slate-900">Unable to load nearby places</p>
        <p className="text-xs text-slate-500 leading-relaxed">{placesError}</p>
        <button
          type="button"
          onClick={onRetryPlaces}
          className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3945] transition-colors whitespace-nowrap"
        >
          Retry search
        </button>
      </div>
    );
  }

  if (scheduledStops.length === 0) {
    return (
      <div className="p-6 text-center space-y-3">
        <p className="text-sm font-medium text-slate-900">No stops in this route yet</p>
        <p className="text-xs text-slate-500 leading-relaxed">
          Widen your time budget, enable more stop categories, or pick nearby places directly from the Discover list.
        </p>
        <button
          type="button"
          onClick={onOpenDiscover}
          className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3945] transition-colors whitespace-nowrap"
        >
          Browse nearby places
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/* Time Budget Summary */}
      <div className="px-5 py-4 border-b border-slate-200 bg-white space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs text-slate-500">Planned tour duration</p>
            <p className="text-xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
              {formatDurationMinutes(totalMinutes)}
              <span className="text-sm font-normal text-slate-400">
                {' '}
                / {formatDurationMinutes(budget)}
              </span>
            </p>
          </div>
          <div className="text-right">
            <p
              className={`text-xs font-medium tabular-nums ${
                isOver ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {isOver
                ? `${formatDurationMinutes(Math.abs(remaining))} over budget`
                : `${formatDurationMinutes(remaining)} spare`}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {formatDistance(totalDistanceMeters)} · {scheduledStops.length} stops
            </p>
          </div>
        </div>

        {/* Clean segmented budget bar */}
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
            <div
              className="h-full bg-[#0F4C5C] transition-all duration-200"
              style={{ width: `${walkPct}%` }}
            />
            <div
              className={`h-full transition-all duration-200 ${
                isOver ? 'bg-rose-500' : 'bg-amber-600/80'
              }`}
              style={{ width: `${dwellPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
            <span>Walk {formatDurationMinutes(totalWalkMinutes)}</span>
            <span>Stops {formatDurationMinutes(totalDwellMinutes)}</span>
            <span>Finishes {endClock}</span>
          </div>
        </div>

        {isOver && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="text-xs text-rose-700">Trim the last stop to fit your window.</p>
            <button
              type="button"
              onClick={onTrimToFit}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium hover:bg-rose-100 whitespace-nowrap shrink-0"
            >
              <Scissors className="w-3 h-3" />
              Trim to fit
            </button>
          </div>
        )}

        {routeError && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
            {routeError}
          </p>
        )}

        {/* Primary itinerary actions */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onOptimizeOrder}
            disabled={scheduledStops.length < 3}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Route className="w-3.5 h-3.5" />
            Optimize walk
          </button>
          <button
            type="button"
            onClick={onSaveTour}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Bookmark className="w-3.5 h-3.5" />
            Save
          </button>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3945] transition-colors whitespace-nowrap shrink-0"
          >
            <Navigation className="w-3.5 h-3.5" />
            Walk route
          </a>
        </div>
      </div>

      {/* Sequential Timeline */}
      <div className="px-5 py-4 divide-y divide-slate-100">
        {/* Departure row */}
        <div className="pb-3 flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
            S
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-900 truncate">{origin.label}</p>
              <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                {formatClockTime(preferences.startTimeMinutes)}
              </span>
            </div>
            <p className="text-xs text-slate-500">Starting point</p>
          </div>
        </div>

        {scheduledStops.map((stop, index) => {
          const meta = CATEGORY_META[stop.category];
          const isSelected = selectedStopId === stop.id || hoveredStopId === stop.id;
          return (
            <div key={stop.id} className="py-3 space-y-2.5">
              {/* Walking connector from previous stop */}
              <div className="flex items-center gap-2 pl-2 text-[11px] text-slate-500 font-mono tabular-nums">
                <Footprints className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {formatDurationMinutes(stop.walkFromPrevMinutes)} walk ·{' '}
                  {formatDistance(stop.walkFromPrevMeters)}
                </span>
              </div>

              {/* Stop row */}
              <div
                onMouseEnter={() => onHoverStop(stop.id)}
                onMouseLeave={() => onHoverStop(null)}
                onClick={() => onSelectStop(stop.id)}
                className={`group rounded-lg p-2.5 -mx-2.5 cursor-pointer transition-colors ${
                  isSelected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-7 h-7 rounded-full text-white flex items-center justify-center font-mono text-xs font-semibold tabular-nums shrink-0 mt-0.5"
                    style={{ backgroundColor: meta.pinBg }}
                  >
                    {stop.order}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 leading-snug truncate">
                        {stop.name}
                      </h4>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {stop.arrivalClock}
                      </span>
                    </div>

                    {/* Zero-pill unboxed metadata line */}
                    <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
                      {typeof stop.rating === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-slate-700">
                            {stop.rating.toFixed(1)}
                            {stop.userRatingCount ? ` (${stop.userRatingCount.toLocaleString()})` : ''}
                          </span>
                        </>
                      )}
                      {stop.isOpenNow === true && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700">Open now</span>
                        </>
                      )}
                      {stop.isOpenNow === false && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-600">Closed now</span>
                        </>
                      )}
                    </p>

                    {stop.address && (
                      <p className="text-[11px] text-slate-400 truncate">{stop.address}</p>
                    )}

                    {/* Inline stop controls */}
                    <div
                      className="pt-1.5 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onChangeDwell(stop.id, -5)}
                          disabled={stop.dwellMinutes <= 10}
                          aria-label={`Shorten stop at ${stop.name}`}
                          className="w-6 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-1.5 text-[11px] font-mono tabular-nums text-slate-700 min-w-[54px] text-center">
                          {stop.dwellMinutes} min
                        </span>
                        <button
                          type="button"
                          onClick={() => onChangeDwell(stop.id, 5)}
                          disabled={stop.dwellMinutes >= 120}
                          aria-label={`Extend stop at ${stop.name}`}
                          className="w-6 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {stop.googleMapsURI && (
                          <a
                            href={stop.googleMapsURI}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${stop.name} in Google Maps`}
                            className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-[#0F4C5C] hover:bg-white transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onMoveStop(index, -1)}
                          disabled={index === 0}
                          aria-label={`Move ${stop.name} earlier`}
                          className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-white disabled:opacity-30 transition-colors"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveStop(index, 1)}
                          disabled={index === scheduledStops.length - 1}
                          aria-label={`Move ${stop.name} later`}
                          className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-white disabled:opacity-30 transition-colors"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveStop(stop.id)}
                          aria-label={`Remove ${stop.name}`}
                          className="w-6 h-6 rounded flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-white transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Loop return leg */}
        {preferences.loopToStart && (
          <div className="pt-3 space-y-2">
            <div className="flex items-center gap-2 pl-2 text-[11px] text-slate-500 font-mono tabular-nums">
              <Footprints className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                {formatDurationMinutes(returnWalkMinutes)} walk back ·{' '}
                {formatDistance(returnWalkMeters)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-full border-2 border-slate-900 bg-white text-slate-900 flex items-center justify-center text-xs font-semibold shrink-0">
                S
              </div>
              <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-700 truncate">Back to {origin.label}</p>
                <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                  {endClock}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
