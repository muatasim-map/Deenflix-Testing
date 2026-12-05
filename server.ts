import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  handleDiscoverRequest,
  handleResolveChannelRequest,
} from './server/youtubeDiscovery.ts';

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      youtubeDiscoveryConfigured: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
    });
  });

  app.post('/api/youtube/discover', async (req, res) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ??
      req.ip ??
      'local';

    if (req.query?.action === 'resolve-channel') {
      const resolved = await handleResolveChannelRequest({
        handle: req.body?.handle,
        clientIp,
        apiKey: process.env.YOUTUBE_API_KEY,
      });
      res.status(resolved.status).json(resolved.payload);
      return;
    }

    const result = await handleDiscoverRequest({
      body: req.body,
      clientIp,
      apiKey: process.env.YOUTUBE_API_KEY,
    });

    if (result.payload.retryAfterSeconds) {
      res.setHeader('Retry-After', String(result.payload.retryAfterSeconds));
    }
    res.status(result.status).json(result.payload);
  });

  app.post('/api/youtube/resolve-channel', async (req, res) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ??
      req.ip ??
      'local';

    const result = await handleResolveChannelRequest({
      handle: req.body?.handle,
      clientIp,
      apiKey: process.env.YOUTUBE_API_KEY,
    });
    res.status(result.status).json(result.payload);
  });

  if (!IS_PRODUCTION) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    const distIndex = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      if (fs.existsSync(distIndex)) {
        res.sendFile(distIndex);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Deenflix server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Deenflix server:', err);
  process.exit(1);
});
