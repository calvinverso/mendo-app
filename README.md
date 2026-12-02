# Mendo

Discover new music based on your Spotify activity, and create playlists of songs you've probably never heard.

Built in October 2019 with React and a Node/Express server on Heroku ([mendo-server](https://github.com/calvinverso/mendo-server)). The original code is kept as the `v2019` tag.

## 2026 update

- Moved from Create React App to Vite, React 18 and Dart Sass. Same screens, colors, illustrations and animations.
- `react-animate-on-scroll` and antd 3 replaced by a small local `ScrollAnimation` component and `@ant-design/icons`.
- `/playlist/:id` now works as a direct link.
- The dev server runs on `127.0.0.1`, because Spotify no longer accepts `localhost` redirect URIs.

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # production build in dist/
npm run typecheck
```

`VITE_ENDPOINT` in `.env.development` / `.env.production` points to the Mendo server.
