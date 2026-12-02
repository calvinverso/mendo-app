import {
  addItemsToPlaylist,
  createPlaylist,
  getArtist,
  getAlbumTracks,
  getArtistAlbums,
  getRecentlyPlayed,
  getTopArtists,
  getTopTracks,
} from './api';
import { log, since } from '../log';

/**
 * Mendo's playlist recipe.
 *
 * 2019: Spotify's Recommendations endpoint, seeded with your top tracks and tuned with the
 * quiz answers, minus everything in your tracked play history. Spotify closed Recommendations
 * and the audio data (energy, danceability, valence, popularity) to apps like this in 2024-2026.
 *
 * Now: songs from albums and singles by your top artists, minus your recent plays and top
 * tracks, so it's still songs you've probably never heard. The quiz answers name and describe
 * the playlist but can't choose the songs anymore.
 */

export interface QuizAnswers {
  energy: number; // 0.2 to 1.0
  danceability: number; // 0.2 to 1.0
  valence: number; // 0.2 to 1.0 ("How's your mood?")
  popularity: number; // 17 to 85 ("How trendy do you want your songs?")
}

const PLAYLIST_SIZE = 25;
const ALBUMS_PER_ARTIST = 3;

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Your top artists. Spotify's /me/top/artists sometimes returns an empty list even when
 * /me/top/tracks works (a long-standing Spotify issue), so when it's empty, Mendo ranks the
 * artists that appear most in your top tracks and recent plays instead.
 */
export async function getTopArtistsWithFallback(limit = 5): Promise<any[]> {
  for (const range of ['short_term', 'medium_term'] as const) {
    const { items } = await getTopArtists(limit, range);
    if (items.length) return items;
    log('spotify.top_artists_empty', { range }, 'warn');
  }

  const [short, medium, recent] = await Promise.all([
    getTopTracks(50, 'short_term'),
    getTopTracks(50, 'medium_term'),
    getRecentlyPlayed(50),
  ]);
  const counts = new Map<string, { artist: any; count: number }>();
  const tracks = [...short.items, ...medium.items, ...recent.items.map((entry: any) => entry.track)];
  for (const track of tracks) {
    const artist = track?.artists?.[0];
    if (!artist?.id) continue;
    const seen = counts.get(artist.id) || { artist, count: 0 };
    seen.count += 1;
    counts.set(artist.id, seen);
  }
  const ranked = [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
  log('spotify.top_artists_fallback', { tracks: tracks.length, artists: ranked.length });

  // Songs only carry the artist's name and id; fetch each artist for images and genres when possible
  return Promise.all(ranked.map(({ artist }) => getArtist(artist.id).catch(() => artist)));
}

/**
 * Same wording as the 2019 server. (The 2019 mood/trendy mix-up was in the call to
 * Recommendations, not here, so it went away with that endpoint; answers are now passed by name.)
 */
export function createPlaylistDescription({ energy, danceability, valence, popularity }: QuizAnswers): string {
  let desc = 'A ';
  if (energy > 0.6) desc += 'high energy, ';
  else if (energy <= 0.4) desc += 'low energy, ';
  else desc += 'mid energy, ';

  if (danceability > 0.6) desc += 'danceable, ';
  else if (danceability <= 0.4) desc += 'chill, ';

  if (valence > 0.6) desc += 'cheerful, ';
  else if (valence <= 0.4) desc += 'somber, ';

  if (popularity > 60) desc += 'trendy ';
  else if (popularity <= 40) desc += 'niche ';
  else desc += 'hot ';

  return desc + 'playlist created using Mendo';
}

/** Finds up to 25 songs by your top artists that aren't in your recent plays or top tracks. */
export async function findNewSongs(): Promise<string[]> {
  const start = performance.now();
  const [artists, topShort, topMedium, recent] = await Promise.all([
    getTopArtistsWithFallback(5),
    getTopTracks(50, 'short_term'),
    getTopTracks(50, 'medium_term'),
    getRecentlyPlayed(50),
  ]);

  const heardUris = new Set<string>();
  const heardNames = new Set<string>();
  const remember = (track: any) => {
    heardUris.add(track.uri);
    heardNames.add(`${track.name}|${track.artists?.[0]?.name}`.toLowerCase());
  };
  topShort.items.forEach(remember);
  topMedium.items.forEach(remember);
  recent.items.forEach((entry: any) => remember(entry.track));

  // One shuffled list of unheard songs per artist
  const perArtist: string[][] = [];
  let albumCount = 0;
  let skipped = 0;
  for (const artist of artists) {
    const albums = shuffle<any>((await getArtistAlbums(artist.id)).items).slice(0, ALBUMS_PER_ARTIST);
    albumCount += albums.length;
    const songs: string[] = [];
    for (const album of albums) {
      const tracks = (await getAlbumTracks(album.id)).items;
      for (const track of tracks) {
        const key = `${track.name}|${track.artists?.[0]?.name}`.toLowerCase();
        // Skip songs you've played and repeats (the same song as a single and on an album)
        if (heardUris.has(track.uri) || heardNames.has(key)) {
          skipped++;
          continue;
        }
        heardNames.add(key);
        songs.push(track.uri);
      }
    }
    perArtist.push(shuffle(songs));
  }

  // Take turns between artists so one artist doesn't fill the playlist
  const picked: string[] = [];
  while (picked.length < PLAYLIST_SIZE && perArtist.some((songs) => songs.length)) {
    for (const songs of perArtist) {
      const next = songs.shift();
      if (next && picked.length < PLAYLIST_SIZE) picked.push(next);
    }
  }
  log('playlist.songs_found', {
    artists: artists.length,
    heard: heardUris.size,
    albums: albumCount,
    candidates: perArtist.reduce((sum, songs) => sum + songs.length, 0) + picked.length,
    skipped,
    picked: picked.length,
    ms: since(start),
  }, picked.length ? 'info' : 'warn');
  return picked;
}

/**
 * Builds the playlist on the user's Spotify account and returns its id.
 *
 * If a try made the playlist but failed to add its songs, pass that playlist's id as
 * `existingId` to fill it instead of making a second, empty playlist. `onCreated` hears the
 * id as soon as the playlist exists, so the caller can keep it for that retry.
 */
export async function createMendoPlaylist(
  answers: QuizAnswers,
  name: string,
  existingId?: string,
  onCreated?: (id: string) => void,
): Promise<string> {
  // Which step failed goes on the error as `stage`, for the logs
  let stage = 'find_songs';
  try {
    const uris = await findNewSongs();
    if (!uris.length) throw new Error('No new songs found');

    let id = existingId;
    if (!id) {
      stage = 'create_playlist';
      id = (await createPlaylist(name || "Mendo's Awesome Mix", createPlaylistDescription(answers))).id as string;
      onCreated?.(id);
    }
    stage = 'add_songs';
    await addItemsToPlaylist(id, uris);
    log('playlist.filled', { songs: uris.length, reusedEmpty: !!existingId });
    return id;
  } catch (error) {
    if (error && typeof error === 'object') (error as { stage?: string }).stage = stage;
    throw error;
  }
}
