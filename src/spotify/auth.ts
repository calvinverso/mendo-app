/**
 * Spotify login with PKCE (RFC 7636), so Mendo needs no server and no client secret.
 * https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
 *
 * 1. login() makes a random one-time verifier, keeps it in this tab, and sends Spotify
 *    only its SHA-256 hash (the challenge).
 * 2. Spotify redirects back to /callback with a code.
 * 3. handleCallback() trades the code plus the original verifier for tokens.
 */

import { log, logError } from '../log';

const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string;
const REDIRECT_URI = `${window.location.origin}/callback`;
const SCOPES = ['user-top-read', 'user-read-recently-played', 'playlist-modify-public'];

const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';

const VERIFIER_KEY = 'mendo.pkce.verifier';
const STATE_KEY = 'mendo.pkce.state';
const TOKENS_KEY = 'mendo.tokens';

interface Tokens {
  access_token: string;
  refresh_token: string;
  expires_at: number; // ms since epoch
}

function randomString(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const values = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(values, (v) => chars[v % chars.length]).join('');
}

async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function readTokens(): Tokens | null {
  try {
    const raw = localStorage.getItem(TOKENS_KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}

function saveTokens(body: { access_token: string; refresh_token?: string; expires_in: number }) {
  const previous = readTokens();
  const tokens: Tokens = {
    access_token: body.access_token,
    // Spotify may not send a new refresh token; keep the old one in that case
    refresh_token: body.refresh_token || previous?.refresh_token || '',
    expires_at: Date.now() + body.expires_in * 1000,
  };
  localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
}

async function requestToken(params: Record<string, string>) {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
  });
  if (!response.ok) {
    // Spotify's error code, e.g. "invalid_grant" when a refresh token was revoked
    const code = await response.json().then((body) => body?.error, () => undefined);
    throw new Error(`Spotify token request (${params.grant_type}) failed (${response.status}${code ? ` ${code}` : ''})`);
  }
  saveTokens(await response.json());
}

/** Sends the user to Spotify's login page. */
export async function login() {
  log('auth.login_started');
  const verifier = randomString(64);
  const state = randomString(16);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: SCOPES.join(' '),
    code_challenge_method: 'S256',
    code_challenge: await challengeFor(verifier),
    state,
  });
  window.location.href = `${AUTHORIZE_URL}?${params}`;
}

let callbackInFlight: Promise<boolean> | null = null;

/** Finishes the login on /callback. Returns true if the user is now logged in. */
export function handleCallback(): Promise<boolean> {
  if (!callbackInFlight) {
    callbackInFlight = (async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');
      const verifier = sessionStorage.getItem(VERIFIER_KEY);
      const expectedState = sessionStorage.getItem(STATE_KEY);
      sessionStorage.removeItem(VERIFIER_KEY);
      sessionStorage.removeItem(STATE_KEY);

      // Why a login didn't finish: the user said no, or this tab lost its one-time verifier
      // (Spotify opened in another tab or browser, or the page was reloaded)
      const reason = params.get('error') ? `spotify_${params.get('error')}`
        : !code ? 'no_code'
        : !verifier ? 'no_verifier'
        : !state || state !== expectedState ? 'state_mismatch'
        : null;
      if (reason) {
        log('auth.callback_failed', { reason }, 'error');
        return false;
      }

      await requestToken({
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier,
      });
      log('auth.logged_in');
      return true;
    })().catch((error) => {
      logError('auth.callback_failed', error, { reason: 'token_request' });
      return false;
    });
  }
  return callbackInFlight;
}

let refreshInFlight: Promise<void> | null = null;

/** Returns a valid access token, refreshing it first if it's about to expire. */
export async function getAccessToken(): Promise<string | null> {
  const tokens = readTokens();
  if (!tokens) return null;
  if (Date.now() < tokens.expires_at - 60_000) return tokens.access_token;
  if (!tokens.refresh_token) return null;

  if (!refreshInFlight) {
    refreshInFlight = requestToken({
      grant_type: 'refresh_token',
      refresh_token: tokens.refresh_token,
    }).finally(() => {
      refreshInFlight = null;
    });
  }
  try {
    await refreshInFlight;
  } catch (error) {
    logError('auth.refresh_failed', error);
    logout('refresh_failed');
    return null;
  }
  return readTokens()?.access_token ?? null;
}

export function isLoggedIn(): boolean {
  return readTokens() !== null;
}

/** `reason` is only for the logs: why the user was signed out. */
export function logout(reason = 'unknown') {
  if (readTokens()) log('auth.logged_out', { reason }, 'warn');
  localStorage.removeItem(TOKENS_KEY);
}
