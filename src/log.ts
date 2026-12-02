/**
 * Event logging. Every user action and every Spotify failure is sent to /api/log
 * (api/log.ts), which prints it to the Vercel Runtime Logs; in development the lines print
 * in the `npm run dev` terminal and in the browser console.
 *
 * Log counts, statuses, timings and step names. Never log tokens, the user's name or email,
 * or what they typed (playlist names).
 */

type Level = 'info' | 'warn' | 'error';
type Value = string | number | boolean | null | undefined;
export type LogData = Record<string, Value>;

interface Entry {
  event: string;
  level: Level;
  t: number;
  path: string;
  data: LogData;
}

const ENDPOINT = '/api/log';
const FLUSH_AFTER_MS = 2000;
const MAX_BATCH = 20;

// One id per tab, so the dashboard can follow one visit from start to finish
const SESSION = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');

function device(): string {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios'
    : /Android/.test(ua) ? 'android'
    : /Mac/.test(ua) ? 'mac'
    : /Windows/.test(ua) ? 'windows'
    : 'other';
  const browser = /Edg\//.test(ua) ? 'edge'
    : /CriOS|Chrome\//.test(ua) ? 'chrome'
    : /FxiOS|Firefox\//.test(ua) ? 'firefox'
    : /Safari\//.test(ua) ? 'safari'
    : 'other';
  return `${os}/${browser}`;
}

const context = {
  version: __APP_VERSION__,
  device: device(),
  viewport: `${window.innerWidth}x${window.innerHeight}`,
  standalone: window.matchMedia?.('(display-mode: standalone)').matches || undefined,
};

let queue: Entry[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function flush(leaving = false) {
  clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return;
  const body = JSON.stringify({ session: SESSION, context, events: queue });
  queue = [];

  // When the page is closing, sendBeacon is the one request the browser promises to finish
  if (leaving && navigator.sendBeacon?.(ENDPOINT, body)) return;
  fetch(ENDPOINT, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } })
    .catch(() => { /* logging must never break the app */ });
}

/** Records one event. Errors are sent right away; the rest within two seconds. */
export function log(event: string, data: LogData = {}, level: Level = 'info') {
  if (import.meta.env.DEV) {
    (level === 'info' ? console.info : level === 'warn' ? console.warn : console.error)(`[mendo] ${event}`, data);
  }
  queue.push({ event, level, t: Date.now(), path: location.pathname, data });
  if (level === 'error' || queue.length >= MAX_BATCH) flush();
  else if (!timer) timer = setTimeout(flush, FLUSH_AFTER_MS);
}

/** A short, safe description of a thrown value for the logs. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`.slice(0, 300);
  return String(error).slice(0, 300);
}

/** Records a failure at error level with the error's message. */
export function logError(event: string, error: unknown, data: LogData = {}) {
  log(event, { ...data, error: describeError(error) }, 'error');
}

/** Milliseconds since `start` (from performance.now()), rounded. */
export const since = (start: number) => Math.round(performance.now() - start);

// Send what's waiting when the tab is hidden or closed (phones rarely fire "unload")
addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush(true);
});
addEventListener('pagehide', () => flush(true));

// Crashes nobody caught
addEventListener('error', (event) => {
  log('app.crash', { error: describeError(event.error ?? event.message), source: event.filename?.split('/').pop(), line: event.lineno }, 'error');
});
addEventListener('unhandledrejection', (event) => {
  logError('app.unhandled_rejection', event.reason);
});
