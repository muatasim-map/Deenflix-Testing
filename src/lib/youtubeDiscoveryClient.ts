import type {
  DiscoveredYouTubeVideo,
  DiscoveryMode,
  DiscoverySettings,
  DurationBucket,
} from '../types/catalogue';

export interface DiscoveryApiResponse {
  ok: boolean;
  mode: DiscoveryMode;
  query: string;
  cached?: boolean;
  fullMovieIntent?: boolean;
  items: DiscoveredYouTubeVideo[];
  warnings?: string[];
  errorCode?:
    | 'INVALID_INPUT'
    | 'MISSING_API_KEY'
    | 'RATE_LIMITED'
    | 'QUOTA_EXHAUSTED'
    | 'UPSTREAM_ERROR'
    | 'NETWORK_ERROR';
  message?: string;
  retryAfterSeconds?: number;
}

const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;
const clientCache = new Map<string, { expiresAt: number; data: DiscoveryApiResponse }>();
const clientInFlight = new Map<string, Promise<DiscoveryApiResponse>>();

export function clearClientDiscoveryCache(): void {
  clientCache.clear();
  clientInFlight.clear();
}

function makeClientCacheKey(params: {
  query: string;
  mode: DiscoveryMode;
  durationBucket: DurationBucket;
  settings: DiscoverySettings;
}): string {
  const enabledChannels = params.settings.trustedChannels
    .filter((c) => c.enabled)
    .map((c) => c.channelId)
    .sort()
    .join(',');
  return JSON.stringify([
    params.query.trim().toLowerCase(),
    params.mode,
    params.mode === 'trusted-channels' ? enabledChannels : '',
    [...params.settings.blockedChannelIds].sort().join(','),
    [...params.settings.excludedKeywords].sort().join(','),
    params.durationBucket,
    params.settings.regionCode,
    params.settings.relevanceLanguage,
    params.settings.maxResults,
  ]);
}

export async function runYouTubeDiscovery(params: {
  query: string;
  mode: DiscoveryMode;
  durationBucket: DurationBucket;
  settings: DiscoverySettings;
  signal?: AbortSignal;
}): Promise<DiscoveryApiResponse> {
  const trimmed = params.query.trim();
  if (!trimmed || params.mode === 'curated-only') {
    return {
      ok: true,
      mode: params.mode,
      query: trimmed,
      items: [],
    };
  }

  const cacheKey = makeClientCacheKey(params);
  const cached = clientCache.get(cacheKey);
  if (cached && Date.now() <= cached.expiresAt) {
    return { ...cached.data, cached: true };
  }

  const existing = clientInFlight.get(cacheKey);
  if (existing) {
    return existing;
  }

  const requestPromise = (async (): Promise<DiscoveryApiResponse> => {
    try {
      const response = await fetch('/api/youtube/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: params.signal,
        body: JSON.stringify({
          query: trimmed,
          mode: params.mode,
          trustedChannels: params.settings.trustedChannels.map((c) => ({
            channelId: c.channelId,
            label: c.label,
            enabled: c.enabled,
          })),
          blockedChannelIds: params.settings.blockedChannelIds,
          excludedKeywords: params.settings.excludedKeywords,
          durationBucket: params.durationBucket,
          regionCode: params.settings.regionCode,
          relevanceLanguage: params.settings.relevanceLanguage,
          maxResults: params.settings.maxResults,
        }),
      });

      const data = (await response.json()) as DiscoveryApiResponse;
      if (data.ok) {
        if (clientCache.size >= 80) {
          const firstKey = clientCache.keys().next().value;
          if (firstKey) clientCache.delete(firstKey);
        }
        clientCache.set(cacheKey, {
          expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
          data,
        });
      }
      return data;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
      return {
        ok: false,
        mode: params.mode,
        query: trimmed,
        items: [],
        errorCode: 'NETWORK_ERROR',
        message: 'Unable to reach the YouTube discovery endpoint right now.',
      };
    } finally {
      clientInFlight.delete(cacheKey);
    }
  })();

  clientInFlight.set(cacheKey, requestPromise);
  return requestPromise;
}

export async function resolveYouTubeChannelHandle(handle: string): Promise<{
  ok: boolean;
  channelId?: string;
  label?: string;
  message?: string;
}> {
  try {
    const response = await fetch('/api/youtube/discover?action=resolve-channel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle }),
    });
    return (await response.json()) as {
      ok: boolean;
      channelId?: string;
      label?: string;
      message?: string;
    };
  } catch {
    return {
      ok: false,
      message: 'Could not resolve channel handle right now.',
    };
  }
}
