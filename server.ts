import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client initialized strictly server-side
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface GuideStopPayload {
  name: string;
  category: string;
  address?: string;
  dwellMinutes: number;
  arrivalTime?: string;
  rating?: number | null;
}

interface GroundedPlace {
  name?: string;
  url: string;
  reviewSnippets?: string[];
}

function extractReviewSnippets(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim()) {
      out.push(item.trim());
    } else if (item && typeof item === 'object') {
      const maybeText =
        (item as { text?: string; snippet?: string; content?: string }).text ||
        (item as { snippet?: string }).snippet ||
        (item as { content?: string }).content;
      if (typeof maybeText === 'string' && maybeText.trim()) {
        out.push(maybeText.trim());
      }
    }
  }
  return out.slice(0, 3);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/guide', async (req, res) => {
    try {
      const {
        question,
        originLabel,
        latitude,
        longitude,
        timeBudgetMinutes,
        pace,
        stops,
      } = req.body as {
        question?: string;
        originLabel?: string;
        latitude?: number;
        longitude?: number;
        timeBudgetMinutes?: number;
        pace?: string;
        stops?: GuideStopPayload[];
      };

      if (typeof latitude !== 'number' || typeof longitude !== 'number') {
        res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
        return;
      }

      const safeStops = Array.isArray(stops) ? stops.slice(0, 12) : [];
      const stopSummary =
        safeStops.length > 0
          ? safeStops
              .map(
                (s, i) =>
                  `${i + 1}. ${s.name} (${s.category}, ~${s.dwellMinutes} min${
                    s.arrivalTime ? `, arrives ~${s.arrivalTime}` : ''
                  }${s.address ? `, ${s.address}` : ''})`
              )
              .join('\n')
          : 'No stops selected yet — recommend highlights within walking distance.';

      const userPrompt = question?.trim()
        ? question.trim()
        : 'Give a crisp, practical local walking brief for this half-day route: what makes each stop special, one smart food or coffee tip for any cafe stops, best photo angle or light timing at viewpoints, and one nearby hidden detour if time permits.';

      const contextMessage = [
        `Starting area: ${originLabel || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`}`,
        `Time budget: ${timeBudgetMinutes || 180} minutes | Walking pace: ${pace || 'steady'}`,
        `Current sequenced route:\n${stopSummary}`,
        `\nTraveler request:\n${userPrompt}`,
      ].join('\n');

      const ai = getGeminiClient();

      const mapsTool: { type: 'google_maps'; latitude: number; longitude: number } = {
        type: 'google_maps',
        latitude,
        longitude,
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are Stroll, a sharp, knowledgeable local walking tour guide. Use the Google Maps tool to verify real places, hours, atmosphere, and nearby details. Write concise, scannable Markdown with clear headings or short bullets (no bloated essays, no robotic disclaimers, no fabricated facts). Always tailor recommendations to the traveler\'s walking time budget and sequence order.',
        input: contextMessage,
        tools: [mapsTool],
        store: false,
      });

      const markdown = interaction.output_text ?? '';

      // Extract grounded place URLs and review snippets from google_maps_result steps and citations
      const placesByUrl = new Map<string, GroundedPlace>();
      const steps = (interaction.steps ?? []) as Array<Record<string, unknown>>;

      for (const step of steps) {
        if (step.type === 'google_maps_result' && Array.isArray(step.result)) {
          for (const resItem of step.result as Array<Record<string, unknown>>) {
            if (Array.isArray(resItem.places)) {
              for (const place of resItem.places as Array<Record<string, unknown>>) {
                const url = typeof place.url === 'string' ? place.url : undefined;
                if (url) {
                  placesByUrl.set(url, {
                    name: typeof place.name === 'string' ? place.name : undefined,
                    url,
                    reviewSnippets: extractReviewSnippets(place.review_snippets),
                  });
                }
              }
            }
          }
        } else if (step.type === 'model_output' && Array.isArray(step.content)) {
          for (const block of step.content as Array<Record<string, unknown>>) {
            if (block.type === 'text' && Array.isArray(block.annotations)) {
              for (const ann of block.annotations as Array<Record<string, unknown>>) {
                if (ann.type === 'place_citation' && typeof ann.url === 'string') {
                  if (!placesByUrl.has(ann.url)) {
                    placesByUrl.set(ann.url, {
                      name: typeof ann.name === 'string' ? ann.name : undefined,
                      url: ann.url,
                      reviewSnippets: extractReviewSnippets(ann.review_snippets),
                    });
                  }
                } else if (ann.type === 'url_citation' && typeof ann.url === 'string') {
                  if (!placesByUrl.has(ann.url)) {
                    placesByUrl.set(ann.url, {
                      name: typeof ann.title === 'string' ? ann.title : undefined,
                      url: ann.url,
                    });
                  }
                }
              }
            }
          }
        }
      }

      res.json({
        markdown,
        places: Array.from(placesByUrl.values()),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to reach the walking guide service.';
      console.error('Error in /api/guide:', err);
      const status =
        message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
          ? 429
          : message.includes('API_KEY') || message.includes('PERMISSION_DENIED')
            ? 403
            : 500;
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Stroll server listening on http://localhost:${PORT}`);
  });
}

void startServer();
