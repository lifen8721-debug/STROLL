import { useMemo, useState } from 'react';
import { ExternalLink, MapPin, Plus, RefreshCw, Search } from 'lucide-react';
import type { StopCategory, TourOrigin, TourPlace } from '../types/tour';
import { CATEGORY_META, formatDistance, haversineMeters } from '../utils/tourSequencer';

interface DiscoverPanelProps {
  origin: TourOrigin;
  allPlaces: TourPlace[];
  activeStopIds: Set<string>;
  loadingPlaces: boolean;
  onAddPlace: (place: TourPlace) => void;
  onSelectStop: (id: string) => void;
  onRefreshSearch: () => void;
}

function Thumbnail({ place }: { place: TourPlace }) {
  const [broken, setBroken] = useState(false);

  if (!place.photoUrl || broken) {
    return (
      <div className="w-16 h-16 rounded-md bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
        <MapPin className="w-4 h-4" />
      </div>
    );
  }

  return (
    <img
      src={place.photoUrl}
      alt={place.name}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="w-16 h-16 rounded-md object-cover bg-slate-100 shrink-0"
    />
  );
}

export function DiscoverPanel({
  origin,
  allPlaces,
  activeStopIds,
  loadingPlaces,
  onAddPlace,
  onSelectStop,
  onRefreshSearch,
}: DiscoverPanelProps) {
  const [filter, setFilter] = useState<'all' | StopCategory>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allPlaces
      .filter((p) => (filter === 'all' ? true : p.category === filter))
      .filter((p) =>
        q
          ? p.name.toLowerCase().includes(q) ||
            (p.address ?? '').toLowerCase().includes(q) ||
            (p.primaryTypeLabel ?? '').toLowerCase().includes(q)
          : true
      )
      .slice()
      .sort((a, b) => {
        const scoreA = (a.rating ?? 4) * 1.4 - haversineMeters(origin.location, a.location) / 2000;
        const scoreB = (b.rating ?? 4) * 1.4 - haversineMeters(origin.location, b.location) / 2000;
        return scoreB - scoreA;
      });
  }, [allPlaces, filter, query, origin.location]);

  return (
    <div className="flex flex-col">
      <div className="px-5 py-4 border-b border-slate-200 space-y-3 bg-white">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter nearby spots…"
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#0F4C5C] focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]/15 transition-all"
            />
          </div>
          <button
            type="button"
            onClick={onRefreshSearch}
            disabled={loadingPlaces}
            aria-label="Refresh nearby places"
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingPlaces ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Interactive segmented filter */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'landmark', 'cafe', 'viewpoint'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`flex-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === cat
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'all' ? 'All' : CATEGORY_META[cat].plural}
            </button>
          ))}
        </div>
      </div>

      <div className="px-5 py-2 divide-y divide-slate-100">
        {loadingPlaces ? (
          <div className="py-4 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex gap-3">
                <div className="w-16 h-16 rounded-md bg-slate-100 animate-pulse shrink-0" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 w-2/3 rounded bg-slate-100 animate-pulse" />
                  <div className="h-3 w-1/2 rounded bg-slate-100 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">No matching places nearby</p>
            <p className="text-xs text-slate-500">
              Try clearing your filter or moving the starting point.
            </p>
          </div>
        ) : (
          filtered.map((place) => {
            const meta = CATEGORY_META[place.category];
            const inRoute = activeStopIds.has(place.id);
            const dist = haversineMeters(origin.location, place.location);

            return (
              <div
                key={place.id}
                onClick={() => onSelectStop(place.id)}
                className="py-3 flex items-start gap-3 cursor-pointer hover:bg-slate-50 -mx-5 px-5 transition-colors"
              >
                <Thumbnail place={place} />

                <div className="min-w-0 flex-1 space-y-1">
                  <h4 className="text-sm font-semibold text-slate-900 leading-snug truncate">
                    {place.name}
                  </h4>
                  <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5">
                    <span className={`font-medium ${meta.textClass}`}>{meta.label}</span>
                    {typeof place.rating === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-slate-700">
                          {place.rating.toFixed(1)}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDistance(dist)}</span>
                    {place.isOpenNow === true && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700">Open</span>
                      </>
                    )}
                    {place.isOpenNow === false && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-rose-600">Closed</span>
                      </>
                    )}
                  </p>

                  <div
                    className="pt-1 flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {place.googleMapsURI ? (
                      <a
                        href={place.googleMapsURI}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0F4C5C] whitespace-nowrap"
                      >
                        Details
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span />
                    )}

                    {inRoute ? (
                      <span className="text-[11px] font-medium text-slate-400">In route</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAddPlace(place)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#0F4C5C]/25 text-[#0F4C5C] bg-white text-[11px] font-medium hover:bg-[#0F4C5C] hover:text-white transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        Add
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
