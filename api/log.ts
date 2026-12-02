/**
 * POST /api/log: receives batches of events from the app and prints one line per event, so
 * they show up in the Vercel dashboard under the project's Logs tab (Runtime Logs). Search
 * there for an event name (e.g. "spotify.failed") or a session id to follow one visit.
 *
 * In development, vite.config.ts runs this same handler and the lines print in the terminal.
 *
 * What the app sends is counts, statuses and step names only: never tokens, names, emails or
 * playlist titles. This endpoint also strips Spotify ids and caps every field, because
 * anyone can post to it.
 */

type Level = 'info' | 'warn' | 'error';

interface IncomingEvent {
  event?: unknown;
  level?: unknown;
  t?: unknown;
  path?: unknown;
  data?: unknown;
}

const MAX_BODY_BYTES = 64 * 1024;
const MAX_EVENTS = 50;
const MAX_FIELDS = 25;
const MAX_STRING = 300;

// Spotify ids (tracks, artists, playlists) are 22 letters and digits
const SPOTIFY_ID = /\b[A-Za-z0-9]{22}\b/g;

function cleanString(value: string): string {
  return value.replace(SPOTIFY_ID, ':id').slice(0, MAX_STRING);
}

function cleanValue(value: unknown): string | number | boolean | null | undefined {
  if (value === null) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') return cleanString(value);
  return undefined; // objects, arrays, functions: dropped
}

function cleanFields(input: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!input || typeof input !== 'object') return out;
  for (const [key, value] of Object.entries(input).slice(0, MAX_FIELDS)) {
    if (!/^[A-Za-z0-9_]{1,40}$/.test(key)) continue;
    const clean = cleanValue(value);
    if (clean !== undefined) out[key] = clean;
  }
  return out;
}

function print(level: Level, line: string) {
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    // Only the app itself may post (browsers always send Origin on a cross-site POST)
    const origin = request.headers.get('origin');
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    if (origin && host && new URL(origin).host !== host) return new Response('Forbidden', { status: 403 });

    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return new Response('Too large', { status: 413 });

    let body: { session?: unknown; context?: unknown; events?: unknown };
    try {
      body = JSON.parse(text);
    } catch {
      return new Response('Bad JSON', { status: 400 });
    }
    if (!Array.isArray(body.events)) return new Response('No events', { status: 400 });

    const session = typeof body.session === 'string' ? body.session.slice(0, 16) : 'unknown';
    const context = cleanFields(body.context);

    for (const raw of body.events.slice(0, MAX_EVENTS) as IncomingEvent[]) {
      if (typeof raw?.event !== 'string' || !/^[a-z0-9_.]{1,64}$/.test(raw.event)) continue;
      const level: Level = raw.level === 'error' || raw.level === 'warn' ? raw.level : 'info';
      const fields = {
        session,
        ...cleanFields(raw.data),
        path: typeof raw.path === 'string' ? cleanString(raw.path) : undefined,
        at: typeof raw.t === 'number' ? new Date(raw.t).toISOString() : undefined,
        ...context,
      };
      // "[mendo] spotify.failed {...}": the event name first, so the Logs list reads well
      print(level, `[mendo] ${raw.event} ${JSON.stringify(fields)}`);
    }

    return new Response(null, { status: 204 });
  },
};
