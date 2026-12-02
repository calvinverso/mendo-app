import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // Spotify no longer accepts "localhost" in redirect URIs, so serve on the loopback IP
    host: '127.0.0.1',
    port: 5173,
  },
  css: {
    preprocessorOptions: {
      scss: {
        // The 2019 styles use @import and map-get; keep them as they were and hide the warnings
        silenceDeprecations: ['import', 'global-builtin'],
      },
    },
  },
});
