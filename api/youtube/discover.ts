import type { IncomingMessage, ServerResponse } from 'http';
import {
  handleDiscoverRequest,
  handleResolveChannelRequest,
} from '../../server/youtubeDiscovery.ts';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, message: 'Method not allowed' });
    return;
  }

  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim() || 'vercel'
      : 'vercel';

  const action =
    typeof req.query?.action === 'string' ? req.query.action : 'discover';

  if (action === 'resolve-channel') {
    const bodyObj =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {};
    const result = await handleResolveChannelRequest({
      handle: bodyObj.handle,
      clientIp,
      apiKey: process.env.YOUTUBE_API_KEY,
    });
    res.status(result.status).json(result.payload);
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
}
