import { getAccessToken, logout } from './auth';

/**
 * The few Spotify Web API calls Mendo uses, on the endpoints Spotify supports for
 * Development Mode apps after the February 2026 changes.
 * https://developer.spotify.com/documentation/web-api/references/changes/february-2026
 */

const API = 'https://api.spotify.com/v1';

async function spotify(path: string, init: RequestInit = {}, retried = false): Promise<any> {
  const token = await getAccessToken();
  if (!token) throw new Error('Not logged in to Spotify');

  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });

  // Rate limited: wait as long as Spotify asks, then try once more
  if (response.status === 429 && !retried) {
    const seconds = Number(response.headers.get('Retry-After')) || 1;
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    return spotify(path, init, true);
  }
  if (response.status === 401) logout();
  if (!response.ok) throw new Error(`Spotify ${init.method || 'GET'} ${path} failed (${response.status})`);
  return response.status === 204 ? null : response.json();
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
