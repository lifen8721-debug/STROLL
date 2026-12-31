import { Trash2, X } from 'lucide-react';
import type { SavedTourRecord } from '../types/tour';
import { formatDurationMinutes } from '../utils/tourSequencer';

interface SavedToursDrawerProps {
  open: boolean;
  tours: SavedTourRecord[];
  onClose: () => void;
  onLoad: (tour: SavedTourRecord) => void;
  onDelete: (id: string) => void;
}

export function SavedToursDrawer({
  open,
  tours,
  onClose,
  onLoad,
  onDelete,
}: SavedToursDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="absolute inset-0 bg-slate-900/25"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative w-full max-w-sm bg-white h-full border-l border-slate-200 shadow-xl flex flex-col">
        <div className="px-5 h-14 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-slate-900">Saved tours</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved tours"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto thin-scroll p-5 divide-y divide-slate-100">
          {tours.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800">No saved walks yet</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Save any itinerary to revisit it later with refreshed Google Maps hours and ratings.
              </p>
            </div>
          ) : (
            tours.map((tour) => (
              <div key={tour.id} className="py-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {tour.title}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {tour.stopRefs.length} stops ·{' '}
                      {formatDurationMinutes(tour.preferences.timeBudgetMinutes)} ·{' '}
                      {tour.preferences.pace}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDelete(tour.id)}
                    aria-label={`Delete ${tour.title}`}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-50 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">
                    Saved {new Date(tour.savedAt).toLocaleDateString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onLoad(tour);
                      onClose();
                    }}
                    className="text-xs font-medium text-[#0F4C5C] hover:underline whitespace-nowrap"
                  >
                    Load tour
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
