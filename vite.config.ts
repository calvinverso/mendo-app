import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// "0.3.1+f7f92f5": tells the logs which build a visitor was running
function appVersion(): string {
  const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  let commit = process.env.VERCEL_GIT_COMMIT_SHA;
  if (!commit) {
    try {
      commit = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    } catch {
      commit = 'dev';
    }
  }
  return `${version}+${commit.trim().slice(0, 7)}`;
}

/**
 * In development, answers POST /api/log with the same handler Vercel runs in production
 * (api/log.ts), so the app's log lines print in this terminal.
 */
function devLogApi(): Plugin {
  return {
    name: 'mendo-dev-log-api',
    configureServer(server) {
      server.middlewares.use('/api/log', async (req: IncomingMessage, res, next) => {
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === 'string') headers.set(key, value);
          }
          const { default: handler } = await server.ssrLoadModule('/api/log.ts');
          const response: Response = await handler.fetch(
            new Request(`http://${req.headers.host}/api/log`, {
              method: req.method,
              headers,
              body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
            }),
          );
          res.statusCode = response.status;
          res.end(await response.text());
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), devLogApi()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
  },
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
