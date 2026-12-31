import { useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import { ExternalLink, Send } from 'lucide-react';
import type {
  GroundedPlaceLink,
  GuideMessage,
  ScheduledStop,
  TourOrigin,
  TourPreferences,
} from '../types/tour';

interface GuidePanelProps {
  origin: TourOrigin;
  preferences: TourPreferences;
  scheduledStops: ScheduledStop[];
  messages: GuideMessage[];
  onAppendMessage: (msg: GuideMessage) => void;
}

const QUICK_PROMPTS = [
  'Brief me on each stop along this walk',
  'Best coffee or pastry stop near my route',
  'Golden hour timing & viewpoints nearby',
  'One quiet detour if I have 20 extra minutes',
];

export function GuidePanel({
  origin,
  preferences,
  scheduledStops,
  messages,
  onAppendMessage,
}: GuidePanelProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const askGuide = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const userMsg: GuideMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    onAppendMessage(userMsg);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          originLabel: origin.label,
          latitude: origin.location.lat,
          longitude: origin.location.lng,
          timeBudgetMinutes: preferences.timeBudgetMinutes,
          pace: preferences.pace,
          stops: scheduledStops.map((s) => ({
            name: s.name,
            category: s.category,
            address: s.address,
            dwellMinutes: s.dwellMinutes,
            arrivalTime: s.arrivalClock,
            rating: s.rating,
          })),
        }),
      });

      const data = (await response.json()) as {
        markdown?: string;
        places?: GroundedPlaceLink[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || 'Unable to generate walking guide right now.');
      }

      onAppendMessage({
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.markdown || 'No additional notes returned for this route.',
        places: data.places ?? [],
      });
    } catch (err: unknown) {
      const errorText =
        err instanceof Error ? err.message : 'Unable to reach the walking guide.';
      onAppendMessage({
        id: `e-${Date.now()}`,
        role: 'assistant',
        content: errorText,
        error: true,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askGuide(input);
  };

  return (
    <div className="flex flex-col h-full min-h-[420px]">
      <div className="px-5 py-4 border-b border-slate-200 bg-white space-y-2">
        <p className="text-sm font-semibold text-slate-900">Local walking guide</p>
        <p className="text-xs text-slate-500 leading-relaxed">
          Ask about history, cafe orders, opening hours, or detours grounded in live Google Maps data for {origin.label}.
        </p>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => void askGuide(prompt)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 transition-colors text-left"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll px-5 py-4 space-y-4">
        {messages.length === 0 && !loading && (
          <div className="py-8 text-center space-y-2">
            <p className="text-xs text-slate-500">
              Tap one of the prompts above or ask any question about your half-day route.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={
              msg.role === 'user'
                ? 'ml-8 rounded-lg bg-[#0F4C5C] text-white px-3.5 py-2.5 text-xs leading-relaxed'
                : msg.error
                  ? 'rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700'
                  : 'rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-800 space-y-3'
            }
          >
            {msg.role === 'assistant' && !msg.error ? (
              <>
                <div className="prose prose-slate prose-xs max-w-none leading-relaxed [&_h1]:text-sm [&_h1]:font-semibold [&_h2]:text-xs [&_h2]:font-semibold [&_h2]:mt-3 [&_h2]:mb-1 [&_h3]:text-xs [&_h3]:font-semibold [&_h3]:mt-2.5 [&_h3]:mb-1 [&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:pl-4 [&_ul]:list-disc [&_li]:my-0.5 [&_strong]:text-slate-900">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>

                {msg.places && msg.places.length > 0 && (
                  <div className="pt-2.5 border-t border-slate-100 space-y-2">
                    <p className="text-[11px] font-medium text-slate-500">
                      Google Maps sources
                    </p>
                    <ul className="space-y-1.5">
                      {msg.places.slice(0, 8).map((p) => (
                        <li key={p.url} className="space-y-0.5">
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F4C5C] hover:underline"
                          >
                            {p.name || 'View on Google Maps'}
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                          {p.reviewSnippets && p.reviewSnippets.length > 0 && (
                            <p className="text-[11px] text-slate-500 italic line-clamp-2">
                              “{p.reviewSnippets[0]}”
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <p>{msg.content}</p>
            )}
          </div>
        ))}

        {loading && (
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 space-y-2">
            <div className="h-3 w-3/4 rounded bg-slate-100 animate-pulse" />
            <div className="h-3 w-full rounded bg-slate-100 animate-pulse" />
            <div className="h-3 w-2/3 rounded bg-slate-100 animate-pulse" />
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a stop, detour, or cafe…"
          className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-[#0F4C5C] focus:outline-none focus:ring-2 focus:ring-[#0F4C5C]/15 transition-all"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send question"
          className="px-3 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-medium hover:bg-[#0B3945] disabled:opacity-40 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          Ask
        </button>
      </form>
    </div>
  );
}
