# Mendo

Discover new music based on your Spotify activity, and create playlists of songs you've probably never heard.

Built in October 2019 with React and a Node/Express server on Heroku ([mendo-server](https://github.com/calvinverso/mendo-server)). The original code is kept as the `v2019` tag.

## 2026 update

- Moved from Create React App to Vite, React 18 and Dart Sass. Same screens, colors, illustrations and animations.
- `react-animate-on-scroll` and antd 3 replaced by a small local `ScrollAnimation` component and `@ant-design/icons`.
- `/playlist/:id` now works as a direct link.
- The dev server runs on `127.0.0.1`, because Spotify no longer accepts `localhost` redirect URIs.
- No server anymore: Spotify login uses PKCE ([RFC 7636](https://www.rfc-editor.org/rfc/rfc7636)) in the browser, so there's no client secret (`src/spotify/auth.ts`).
- Spotify calls moved to the endpoints Spotify supports for Development Mode apps after its February 2026 changes (`src/spotify/api.ts`).
- New playlist recipe (`src/spotify/mendo.ts`). Spotify closed Recommendations and the audio data the quiz relied on, so Mendo now picks songs from albums and singles by your top artists, minus your recent plays and top tracks. The quiz names and describes the playlist.

## Spotify app setup

In the [Spotify developer dashboard](https://developer.spotify.com/dashboard), the Mendo app needs these redirect URIs:

- `http://127.0.0.1:5173/callback` for local development
- `https://<your-domain>/callback` for the deployed site

The app is in Development Mode, so the owner needs Spotify Premium, and only users added under User Management can log in.

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # production build in dist/
npm run typecheck
```

`VITE_SPOTIFY_CLIENT_ID` in `.env` is the Spotify app's Client ID. It's public by design; there is no secret.
