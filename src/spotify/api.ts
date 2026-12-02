import { getAccessToken, logout } from './auth';
import { describeError, log, since } from '../log';

/**
 * The few Spotify Web API calls Mendo uses, on the endpoints Spotify supports for
 * Development Mode apps after the February 2026 changes.
 * https://developer.spotify.com/documentation/web-api/references/changes/february-2026
 */

const API = 'https://api.spotify.com/v1';

const MAX_ATTEMPTS = 4;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function spotify(path: string, init: RequestInit = {}): Promise<any> {
  // Reads are safe to repeat after a server error or a dropped connection. Writes are only
  // repeated after a 429, which Spotify rejects before doing anything, so a retry can't
  // create a second playlist.
  const method = init.method || 'GET';
  const isRead = method === 'GET';
  const start = performance.now();

  for (let attempt = 1; ; attempt++) {
    const token = await getAccessToken();
    if (!token) {
      log('spotify.no_token', { method, endpoint: path, attempt }, 'warn');
      throw new Error('Not logged in to Spotify');
    }

    const attemptStart = performance.now();
    let response: Response;
    try {
      response = await fetch(`${API}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...init.headers,
        },
      });
    } catch (error) {
      // Network error (offline for a moment, connection reset)
      const retrying = isRead && attempt < MAX_ATTEMPTS;
      log(retrying ? 'spotify.retry' : 'spotify.failed', {
        method, endpoint: path, status: 'network', error: describeError(error),
        attempt, ms: since(attemptStart), totalMs: since(start), online: navigator.onLine,
      }, retrying ? 'warn' : 'error');
      if (retrying) {
        await wait(500 * 2 ** (attempt - 1));
        continue;
      }
      throw error;
    }

    const { status } = response;
    const retryAfter = response.headers.get('Retry-After');
    // Rate limited: wait as long as Spotify asks (it sends Retry-After in seconds).
    // Spotify's servers also sometimes fail briefly (500, 502, 503, 504).
    const retrying = attempt < MAX_ATTEMPTS && (status === 429 || (status >= 500 && isRead));

    if (!response.ok) {
      log(retrying ? 'spotify.retry' : 'spotify.failed', {
        method, endpoint: path, status, retryAfter, attempt,
        ms: since(attemptStart), totalMs: since(start),
        // Spotify's own reason, e.g. "API rate limit exceeded" (never contains the token)
        reason: retrying ? undefined : await response.clone().json().then((b) => b?.error?.message, () => undefined),
      }, retrying ? 'warn' : 'error');
    } else if (attempt > 1) {
      log('spotify.recovered', { method, endpoint: path, status, attempt, totalMs: since(start) });
    }

    if (retrying) {
      const seconds = status === 429 ? Number(retryAfter) || 2 ** attempt : 0.5 * 2 ** (attempt - 1);
      await wait(Math.min(seconds, 30) * 1000);
      continue;
    }

    if (status === 401) logout('spotify_401');
    if (!response.ok) throw new Error(`Spotify ${method} ${path} failed (${status})`);
    return status === 204 ? null : response.json();
  }
}

export type TimeRange = 'short_term' | 'medium_term' | 'long_term';

export const getMe = () => spotify('/me');

export const getTopTracks = (limit: number, time_range: TimeRange) =>
  spotify(`/me/top/tracks?limit=${limit}&time_range=${time_range}`);

export const getTopArtists = (limit: number, time_range: TimeRange) =>
  spotify(`/me/top/artists?limit=${limit}&time_range=${time_range}`);

export const getRecentlyPlayed = (limit: number) => spotify(`/me/player/recently-played?limit=${limit}`);

export const getArtist = (artistId: string) => spotify(`/artists/${artistId}`);

export const getArtistAlbums = (artistId: string) =>
  spotify(`/artists/${artistId}/albums?include_groups=album,single&limit=20`);

export const getAlbumTracks = (albumId: string) => spotify(`/albums/${albumId}/tracks?limit=50`);

/** Playlist items now live under items.items[].item (renamed from tracks.items[].track). */
export const getPlaylist = (playlistId: string) => spotify(`/playlists/${playlistId}`);

export const createPlaylist = (name: string, description: string) =>
  spotify('/me/playlists', {
    method: 'POST',
    body: JSON.stringify({ name, description, public: true }),
  });

/** Spotify accepts up to 100 URIs per request. */
export const addItemsToPlaylist = (playlistId: string, uris: string[]) =>
  spotify(`/playlists/${playlistId}/items`, {
    method: 'POST',
    body: JSON.stringify({ uris: uris.slice(0, 100) }),
  });
