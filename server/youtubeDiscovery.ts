export type DiscoveryMode = 'curated-only' | 'trusted-channels' | 'extended-filtered';

export type ServerDurationBucket =
  | 'all'
  | 'under-15'
  | '15-30'
  | '30-60'
  | '60-plus'
  | 'unknown';

export interface TrustedChannelInput {
  channelId: string;
  label: string;
  enabled: boolean;
}

export interface DiscoverRequestInput {
  query: string;
  mode: DiscoveryMode;
  trustedChannels: TrustedChannelInput[];
  blockedChannelIds: string[];
  excludedKeywords: string[];
  durationBucket: ServerDurationBucket;
  regionCode: string;
  relevanceLanguage: string;
  maxResults: number;
}

export interface RawYouTubeVideoCandidate {
  videoId: string;
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  thumbnailUrl: string;
  isoDuration?: string;
  embeddable: boolean;
  privacyStatus?: string;
  blockedRegions?: string[];
  allowedRegions?: string[];
  liveBroadcastContent?: string;
}

export interface DiscoveredVideoResult {
  videoId: string;
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  durationLabel: string;
  classification: 'full-length' | 'clip-or-trailer' | 'standard';
  trustTier: 'trusted-channel' | 'filtered-external';
  matchedTrustedChannelLabel?: string;
  relevanceScore: number;
  embeddable: boolean;
}

export interface DiscoverResponsePayload {
  ok: boolean;
  mode: DiscoveryMode;
  query: string;
  cached?: boolean;
  fullMovieIntent?: boolean;
  items: DiscoveredVideoResult[];
  warnings?: string[];
  errorCode?:
    | 'INVALID_INPUT'
    | 'MISSING_API_KEY'
    | 'RATE_LIMITED'
    | 'QUOTA_EXHAUSTED'
    | 'UPSTREAM_ERROR';
  message?: string;
  retryAfterSeconds?: number;
}

const YOUTUBE_CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{20,}$/;
const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const ISO_DURATION_RE = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i;

const CLIP_OR_TRAILER_TERMS = [
  'trailer',
  'teaser',
  'promo',
  'preview',
  'clip',
  'scene',
  'snippet',
  'review',
  'reaction',
  'breakdown',
  'explained',
  'behind the scenes',
  'ost',
  'soundtrack',
  'short film',
  '#shorts',
];

const FULL_MOVIE_QUERY_TERMS = [
  'movie',
  'film',
  'full movie',
  'full film',
  'documentary',
  'feature',
  'cinema',
];

const FULL_LENGTH_TITLE_HINTS = [
  'full movie',
  'full film',
  'full documentary',
  'complete movie',
  'feature film',
];

const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const MAX_TRUSTED_CHANNELS_PER_SEARCH = 8;

interface CacheEntry {
  expiresAt: number;
  payload: DiscoverResponsePayload;
}

const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<DiscoverResponsePayload>>();
const rateLimitBuckets = new Map<string, number[]>();

export function clearDiscoveryServerCaches(): void {
  responseCache.clear();
  inFlightRequests.clear();
  rateLimitBuckets.clear();
}

/**
 * Parses YouTube ISO 8601 duration strings (e.g., "PT1H45M12S") into whole seconds.
 */
export function parseIso8601Duration(iso: string | undefined | null): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const trimmed = iso.trim();
  const match = trimmed.match(ISO_DURATION_RE);
  if (!match) return null;
  const hours = Number.parseInt(match[1] ?? '0', 10);
  const minutes = Number.parseInt(match[2] ?? '0', 10);
  const seconds = Number.parseInt(match[3] ?? '0', 10);
  const total = hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) && total > 0 ? total : null;
}

export function formatVideoDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return 'Unknown duration';
  }
  const rounded = Math.round(seconds);
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  if (h > 0) {
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  if (m > 0) {
    return `${m}m`;
  }
  return `${s}s`;
}

export function matchesDurationFilter(
  durationSeconds: number | null,
  bucket: ServerDurationBucket
): boolean {
  if (bucket === 'all') return true;
  if (durationSeconds === null || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return bucket === 'unknown';
  }
  if (bucket === 'unknown') return false;
  const mins = durationSeconds / 60;
  if (bucket === 'under-15') return mins < 15;
  if (bucket === '15-30') return mins >= 15 && mins < 30;
  if (bucket === '30-60') return mins >= 30 && mins < 60;
  if (bucket === '60-plus') return mins >= 60;
  return true;
}

export function isFullMovieIntentQuery(query: string): boolean {
  const lower = query.toLowerCase();
  return FULL_MOVIE_QUERY_TERMS.some((term) => lower.includes(term));
}

export function classifyDiscoveredVideo(
  query: string,
  title: string,
  description: string,
  durationSeconds: number | null
): 'full-length' | 'clip-or-trailer' | 'standard' {
  const hay = `${title} ${description.slice(0, 280)}`.toLowerCase();
  const hasClipTerm = CLIP_OR_TRAILER_TERMS.some((term) => hay.includes(term));
  const hasFullHint = FULL_LENGTH_TITLE_HINTS.some((term) => hay.includes(term));

  if (durationSeconds !== null) {
    // Under 15 minutes or explicit trailer/review/clip language under 35 minutes is clip-or-trailer
    if (durationSeconds < 15 * 60 || (hasClipTerm && durationSeconds < 35 * 60)) {
      return 'clip-or-trailer';
    }
    // 45+ minutes without trailer wording counts as full-length content
    if (durationSeconds >= 45 * 60 && !hasClipTerm) {
      return 'full-length';
    }
    // Feature length >= 70 min even if title mentions "movie review" edge-case? Check full hint
    if (durationSeconds >= 70 * 60 && hasFullHint) {
      return 'full-length';
    }
  } else if (hasClipTerm) {
    return 'clip-or-trailer';
  }

  if (isFullMovieIntentQuery(query) && durationSeconds !== null && durationSeconds < 20 * 60) {
    return 'clip-or-trailer';
  }

  return 'standard';
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9\u0600-\u06ff]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function filterAndScoreYouTubeVideos(
  candidates: RawYouTubeVideoCandidate[],
  input: DiscoverRequestInput
): DiscoveredVideoResult[] {
  const blockedSet = new Set(input.blockedChannelIds.map((id) => id.trim()));
  const trustedMap = new Map<string, TrustedChannelInput>();
  for (const ch of input.trustedChannels) {
    if (ch.enabled && YOUTUBE_CHANNEL_ID_RE.test(ch.channelId)) {
      trustedMap.set(ch.channelId, ch);
    }
  }

  const excludedTerms = input.excludedKeywords
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  const queryTokens = normalizeTokens(input.query);
  const movieIntent = isFullMovieIntentQuery(input.query);
  const seenVideoIds = new Set<string>();
  const results: DiscoveredVideoResult[] = [];

  for (const cand of candidates) {
    if (!YOUTUBE_VIDEO_ID_RE.test(cand.videoId)) continue;
    if (seenVideoIds.has(cand.videoId)) continue;
    seenVideoIds.add(cand.videoId);

    // Must be public, embeddable, and non-upcoming live broadcast
    if (!cand.embeddable) continue;
    if (cand.privacyStatus && cand.privacyStatus !== 'public') continue;
    if (cand.liveBroadcastContent === 'upcoming') continue;

    // Blocked channel enforcement
    if (blockedSet.has(cand.channelId)) continue;

    // Region restriction enforcement
    const region = input.regionCode.toUpperCase();
    if (cand.blockedRegions?.some((r) => r.toUpperCase() === region)) continue;
    if (
      cand.allowedRegions &&
      cand.allowedRegions.length > 0 &&
      !cand.allowedRegions.some((r) => r.toUpperCase() === region)
    ) {
      continue;
    }

    // In trusted-channels mode, enforce explicit allowlist membership
    const matchedTrusted = trustedMap.get(cand.channelId);
    if (input.mode === 'trusted-channels' && !matchedTrusted) continue;

    // Excluded keyword check across title, description & channelTitle
    const hayLower = `${cand.title} ${cand.description} ${cand.channelTitle}`.toLowerCase();
    if (excludedTerms.some((term) => hayLower.includes(term))) {
      continue;
    }

    const durationSeconds = parseIso8601Duration(cand.isoDuration);
    if (!matchesDurationFilter(durationSeconds, input.durationBucket)) {
      continue;
    }

    const classification = classifyDiscoveredVideo(
      input.query,
      cand.title,
      cand.description,
      durationSeconds
    );

    // Compute relevance score prioritizing trusted channels, query alignment, and full-length intent
    let score = 0;
    if (matchedTrusted) {
      score += 45;
    }

    const titleLower = cand.title.toLowerCase();
    const channelLower = cand.channelTitle.toLowerCase();
    for (const tok of queryTokens) {
      if (titleLower.includes(tok)) score += 18;
      else if (channelLower.includes(tok)) score += 10;
      else if (hayLower.includes(tok)) score += 4;
    }

    // Require minimum query token relevance if query has meaningful terms
    if (queryTokens.length > 0) {
      const matchedCount = queryTokens.filter((tok) => hayLower.includes(tok)).length;
      if (matchedCount === 0) continue;
    }

    if (movieIntent) {
      if (classification === 'full-length') score += 35;
      else if (classification === 'clip-or-trailer') score -= 22;
    }

    results.push({
      videoId: cand.videoId,
      title: cand.title,
      description: cand.description.slice(0, 320),
      channelId: cand.channelId,
      channelTitle: cand.channelTitle,
      publishedAt: cand.publishedAt,
      thumbnailUrl:
        cand.thumbnailUrl || `https://i.ytimg.com/vi/${cand.videoId}/hqdefault.jpg`,
      durationSeconds,
      durationLabel: formatVideoDuration(durationSeconds),
      classification,
      trustTier: matchedTrusted ? 'trusted-channel' : 'filtered-external',
      matchedTrustedChannelLabel: matchedTrusted?.label,
      relevanceScore: score,
      embeddable: true,
    });
  }

  results.sort((a, b) => {
    if (b.relevanceScore !== a.relevanceScore) {
      return b.relevanceScore - a.relevanceScore;
    }
    return (b.durationSeconds ?? 0) - (a.durationSeconds ?? 0);
  });

  return results.slice(0, input.maxResults);
}

export function validateDiscoverPayload(rawBody: unknown): {
  valid: boolean;
  input?: DiscoverRequestInput;
  error?: string;
} {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }
  const obj = rawBody as Record<string, unknown>;
  const query = typeof obj.query === 'string' ? obj.query.trim() : '';
  if (!query || query.length > 120) {
    return { valid: false, error: 'Search query must be between 1 and 120 characters.' };
  }

  const mode = obj.mode;
  if (
    mode !== 'curated-only' &&
    mode !== 'trusted-channels' &&
    mode !== 'extended-filtered'
  ) {
    return { valid: false, error: 'Invalid discovery mode.' };
  }

  const trustedChannels: TrustedChannelInput[] = [];
  const seenTrusted = new Set<string>();
  if (Array.isArray(obj.trustedChannels)) {
    for (const item of obj.trustedChannels.slice(0, 35)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.channelId === 'string' ? rec.channelId.trim() : '';
      if (!YOUTUBE_CHANNEL_ID_RE.test(id) || seenTrusted.has(id)) continue;
      seenTrusted.add(id);
      trustedChannels.push({
        channelId: id,
        label:
          typeof rec.label === 'string' && rec.label.trim()
            ? rec.label.trim().slice(0, 80)
            : id,
        enabled: typeof rec.enabled === 'boolean' ? rec.enabled : true,
      });
    }
  }

  const blockedChannelIds: string[] = [];
  const seenBlocked = new Set<string>();
  if (Array.isArray(obj.blockedChannelIds)) {
    for (const id of obj.blockedChannelIds.slice(0, 100)) {
      if (typeof id !== 'string') continue;
      const clean = id.trim();
      if (YOUTUBE_CHANNEL_ID_RE.test(clean) && !seenBlocked.has(clean)) {
        seenBlocked.add(clean);
        blockedChannelIds.push(clean);
      }
    }
  }

  const excludedKeywords: string[] = [];
  const seenKeywords = new Set<string>();
  if (Array.isArray(obj.excludedKeywords)) {
    for (const kw of obj.excludedKeywords.slice(0, 60)) {
      if (typeof kw !== 'string') continue;
      const clean = kw.trim().toLowerCase().slice(0, 60);
      if (clean && !seenKeywords.has(clean)) {
        seenKeywords.add(clean);
        excludedKeywords.push(clean);
      }
    }
  }

  const validBuckets = new Set<ServerDurationBucket>([
    'all',
    'under-15',
    '15-30',
    '30-60',
    '60-plus',
    'unknown',
  ]);
  const durationBucket: ServerDurationBucket =
    typeof obj.durationBucket === 'string' &&
    validBuckets.has(obj.durationBucket as ServerDurationBucket)
      ? (obj.durationBucket as ServerDurationBucket)
      : 'all';

  const regionCode =
    typeof obj.regionCode === 'string' && /^[A-Za-z]{2}$/.test(obj.regionCode.trim())
      ? obj.regionCode.trim().toUpperCase()
      : 'US';

  const relevanceLanguage =
    typeof obj.relevanceLanguage === 'string' &&
    /^[A-Za-z]{2,3}$/.test(obj.relevanceLanguage.trim())
      ? obj.relevanceLanguage.trim().toLowerCase()
      : 'en';

  const maxResults =
    typeof obj.maxResults === 'number' && Number.isFinite(obj.maxResults)
      ? Math.max(6, Math.min(25, Math.round(obj.maxResults)))
      : 18;

  return {
    valid: true,
    input: {
      query,
      mode,
      trustedChannels,
      blockedChannelIds,
      excludedKeywords,
      durationBucket,
      regionCode,
      relevanceLanguage,
      maxResults,
    },
  };
}

function checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateLimitBuckets.get(clientKey) ?? []).filter((t) => t > cutoff);

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000));
    rateLimitBuckets.set(clientKey, timestamps);
    return { allowed: false, retryAfterSeconds };
  }

  timestamps.push(now);
  if (rateLimitBuckets.size > 500) {
    const firstKey = rateLimitBuckets.keys().next().value;
    if (firstKey) rateLimitBuckets.delete(firstKey);
  }
  rateLimitBuckets.set(clientKey, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}

function makeCacheKey(input: DiscoverRequestInput): string {
  const enabledChannels = input.trustedChannels
    .filter((c) => c.enabled)
    .map((c) => c.channelId)
    .sort()
    .join(',');
  const blocked = [...input.blockedChannelIds].sort().join(',');
  const excluded = [...input.excludedKeywords].sort().join(',');
  return JSON.stringify([
    input.query.toLowerCase(),
    input.mode,
    input.mode === 'trusted-channels' ? enabledChannels : '',
    blocked,
    excluded,
    input.durationBucket,
    input.regionCode,
    input.relevanceLanguage,
    input.maxResults,
  ]);
}

function getCachedDiscovery(cacheKey: string): DiscoverResponsePayload | null {
  const entry = responseCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(cacheKey);
    return null;
  }
  return { ...entry.payload, cached: true };
}

function setCachedDiscovery(cacheKey: string, payload: DiscoverResponsePayload): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    payload,
  });
}

class YouTubeUpstreamError extends Error {
  errorCode: 'QUOTA_EXHAUSTED' | 'UPSTREAM_ERROR';
  constructor(errorCode: 'QUOTA_EXHAUSTED' | 'UPSTREAM_ERROR', message: string) {
    super(message);
    this.errorCode = errorCode;
  }
}

async function callYouTubeSearch(
  apiKey: string,
  params: {
    query: string;
    channelId?: string;
    regionCode: string;
    relevanceLanguage: string;
    maxResults: number;
    durationBucket: ServerDurationBucket;
  }
): Promise<string[]> {
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('q', params.query);
  url.searchParams.set('type', 'video');
  url.searchParams.set('safeSearch', 'strict');
  url.searchParams.set('videoEmbeddable', 'true');
  url.searchParams.set('videoSyndicated', 'true');
  url.searchParams.set('order', 'relevance');
  url.searchParams.set('regionCode', params.regionCode);
  url.searchParams.set('relevanceLanguage', params.relevanceLanguage);
  url.searchParams.set('maxResults', String(params.maxResults));
  if (params.channelId) {
    url.searchParams.set('channelId', params.channelId);
  }
  if (params.durationBucket === '60-plus') {
    url.searchParams.set('videoDuration', 'long');
  }
  url.searchParams.set('key', apiKey);

  const response = await fetch(url.toString());
  if (!response.ok) {
    let reason = '';
    try {
      const errJson = (await response.json()) as {
        error?: { errors?: Array<{ reason?: string }> };
      };
      reason = errJson.error?.errors?.[0]?.reason ?? '';
    } catch {
      // ignore body parse failure
    }
    if (
      response.status === 403 &&
      (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded')
    ) {
      throw new YouTubeUpstreamError(
        'QUOTA_EXHAUSTED',
        'Daily YouTube discovery quota has been reached. Local Deenflix catalogue search remains fully available.'
      );
    }
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new YouTubeUpstreamError(
        'UPSTREAM_ERROR',
        'YouTube Data API rejected the discovery request. Verify the server YOUTUBE_API_KEY configuration.'
      );
    }
    throw new YouTubeUpstreamError(
      'UPSTREAM_ERROR',
      `YouTube Data API returned HTTP ${response.status}.`
    );
  }

  const data = (await response.json()) as {
    items?: Array<{ id?: { videoId?: string } }>;
  };

  const ids: string[] = [];
  for (const item of data.items ?? []) {
    const vid = item.id?.videoId;
    if (vid && YOUTUBE_VIDEO_ID_RE.test(vid)) {
      ids.push(vid);
    }
  }
  return ids;
}

async function fetchYouTubeVideoDetails(
  apiKey: string,
  videoIds: string[]
): Promise<RawYouTubeVideoCandidate[]> {
  if (videoIds.length === 0) return [];
  const uniqueIds = Array.from(new Set(videoIds)).slice(0, 50);

  const url = new URL('https://www.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'snippet,contentDetails,status');
  url.searchParams.set('id', uniqueIds.join(','));
  url.searchParams.set('key', apiKey);

  const response = await fetch(url.toString());
  if (!response.ok) {
    if (response.status === 403) {
      throw new YouTubeUpstreamError(
        'QUOTA_EXHAUSTED',
        'Daily YouTube discovery quota has been reached while verifying video metadata.'
      );
    }
    throw new YouTubeUpstreamError(
      'UPSTREAM_ERROR',
      `YouTube video metadata check failed with HTTP ${response.status}.`
    );
  }

  const data = (await response.json()) as {
    items?: Array<{
      id?: string;
      snippet?: {
        title?: string;
        description?: string;
        channelId?: string;
        channelTitle?: string;
        publishedAt?: string;
        liveBroadcastContent?: string;
        thumbnails?: {
          high?: { url?: string };
          medium?: { url?: string };
          default?: { url?: string };
        };
      };
      contentDetails?: {
        duration?: string;
        regionRestriction?: {
          blocked?: string[];
          allowed?: string[];
        };
      };
      status?: {
        embeddable?: boolean;
        privacyStatus?: string;
      };
    }>;
  };

  const candidates: RawYouTubeVideoCandidate[] = [];
  for (const item of data.items ?? []) {
    const videoId = item.id ?? '';
    if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) continue;
    const sn = item.snippet;
    if (!sn) continue;
    const thumb =
      sn.thumbnails?.high?.url ??
      sn.thumbnails?.medium?.url ??
      sn.thumbnails?.default?.url ??
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    candidates.push({
      videoId,
      title: sn.title ?? 'Untitled YouTube Video',
      description: sn.description ?? '',
      channelId: sn.channelId ?? '',
      channelTitle: sn.channelTitle ?? 'YouTube Channel',
      publishedAt: sn.publishedAt ?? '',
      thumbnailUrl: thumb,
      isoDuration: item.contentDetails?.duration,
      embeddable: item.status?.embeddable !== false,
      privacyStatus: item.status?.privacyStatus,
      blockedRegions: item.contentDetails?.regionRestriction?.blocked,
      allowedRegions: item.contentDetails?.regionRestriction?.allowed,
      liveBroadcastContent: sn.liveBroadcastContent,
    });
  }
  return candidates;
}

async function executeYouTubeDiscovery(
  input: DiscoverRequestInput,
  apiKey: string
): Promise<DiscoverResponsePayload> {
  const warnings: string[] = [];
  let candidateIds: string[] = [];

  if (input.mode === 'trusted-channels') {
    const enabledChannels = input.trustedChannels
      .filter((c) => c.enabled && YOUTUBE_CHANNEL_ID_RE.test(c.channelId))
      .slice(0, MAX_TRUSTED_CHANNELS_PER_SEARCH);

    if (input.trustedChannels.filter((c) => c.enabled).length > MAX_TRUSTED_CHANNELS_PER_SEARCH) {
      warnings.push(
        `Trusted channel discovery searched your first ${MAX_TRUSTED_CHANNELS_PER_SEARCH} enabled channels to conserve API quota.`
      );
    }

    if (enabledChannels.length === 0) {
      return {
        ok: true,
        mode: input.mode,
        query: input.query,
        fullMovieIntent: isFullMovieIntentQuery(input.query),
        items: [],
        warnings: [
          'No trusted YouTube channels are currently enabled. Enable channels in Studio → YouTube Sources or switch to Extended filtered YouTube discovery.',
        ],
      };
    }

    const settled = await Promise.allSettled(
      enabledChannels.map((ch) =>
        callYouTubeSearch(apiKey, {
          query: input.query,
          channelId: ch.channelId,
          regionCode: input.regionCode,
          relevanceLanguage: input.relevanceLanguage,
          maxResults: 8,
          durationBucket: input.durationBucket,
        })
      )
    );

    const quotaErr = settled.find(
      (r) =>
        r.status === 'rejected' &&
        r.reason instanceof YouTubeUpstreamError &&
        r.reason.errorCode === 'QUOTA_EXHAUSTED'
    );
    if (quotaErr && quotaErr.status === 'rejected') {
      throw quotaErr.reason;
    }

    const firstFatal = settled.find(
      (r) => r.status === 'rejected' && r.reason instanceof YouTubeUpstreamError
    );

    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        candidateIds.push(...outcome.value);
      }
    }

    if (candidateIds.length === 0 && firstFatal && firstFatal.status === 'rejected') {
      throw firstFatal.reason;
    }
  } else {
    candidateIds = await callYouTubeSearch(apiKey, {
      query: input.query,
      regionCode: input.regionCode,
      relevanceLanguage: input.relevanceLanguage,
      maxResults: 25,
      durationBucket: input.durationBucket,
    });
  }

  const uniqueCandidateIds = Array.from(new Set(candidateIds)).slice(0, 50);
  if (uniqueCandidateIds.length === 0) {
    return {
      ok: true,
      mode: input.mode,
      query: input.query,
      fullMovieIntent: isFullMovieIntentQuery(input.query),
      items: [],
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  const details = await fetchYouTubeVideoDetails(apiKey, uniqueCandidateIds);
  const items = filterAndScoreYouTubeVideos(details, input);

  return {
    ok: true,
    mode: input.mode,
    query: input.query,
    cached: false,
    fullMovieIntent: isFullMovieIntentQuery(input.query),
    items,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

export async function handleDiscoverRequest(options: {
  body: unknown;
  clientIp: string;
  apiKey: string | undefined;
}): Promise<{ status: number; payload: DiscoverResponsePayload }> {
  const validated = validateDiscoverPayload(options.body);
  if (!validated.valid || !validated.input) {
    return {
      status: 400,
      payload: {
        ok: false,
        mode: 'trusted-channels',
        query: '',
        items: [],
        errorCode: 'INVALID_INPUT',
        message: validated.error ?? 'Invalid discovery search request.',
      },
    };
  }

  const input = validated.input;
  if (input.mode === 'curated-only') {
    return {
      status: 200,
      payload: {
        ok: true,
        mode: 'curated-only',
        query: input.query,
        items: [],
      },
    };
  }

  const cleanApiKey = (options.apiKey ?? '').trim();
  if (!cleanApiKey) {
    return {
      status: 503,
      payload: {
        ok: false,
        mode: input.mode,
        query: input.query,
        items: [],
        errorCode: 'MISSING_API_KEY',
        message:
          'YouTube discovery requires a server-side YOUTUBE_API_KEY secret. Curated Deenflix catalogue search remains active.',
      },
    };
  }

  const cacheKey = makeCacheKey(input);
  const cached = getCachedDiscovery(cacheKey);
  if (cached) {
    return { status: 200, payload: cached };
  }

  const rate = checkRateLimit(options.clientIp || 'unknown');
  if (!rate.allowed) {
    return {
      status: 429,
      payload: {
        ok: false,
        mode: input.mode,
        query: input.query,
        items: [],
        errorCode: 'RATE_LIMITED',
        retryAfterSeconds: rate.retryAfterSeconds,
        message: `Too many discovery requests. Please retry in ${rate.retryAfterSeconds}s.`,
      },
    };
  }

  const existingInFlight = inFlightRequests.get(cacheKey);
  if (existingInFlight) {
    try {
      const payload = await existingInFlight;
      return { status: payload.ok ? 200 : 502, payload };
    } catch {
      return {
        status: 502,
        payload: {
          ok: false,
          mode: input.mode,
          query: input.query,
          items: [],
          errorCode: 'UPSTREAM_ERROR',
          message: 'YouTube discovery failed.',
        },
      };
    }
  }

  const promise = executeYouTubeDiscovery(input, cleanApiKey)
    .then((payload) => {
      if (payload.ok) {
        setCachedDiscovery(cacheKey, payload);
      }
      return payload;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, promise);

  try {
    const payload = await promise;
    return { status: 200, payload };
  } catch (err) {
    if (err instanceof YouTubeUpstreamError) {
      return {
        status: err.errorCode === 'QUOTA_EXHAUSTED' ? 429 : 502,
        payload: {
          ok: false,
          mode: input.mode,
          query: input.query,
          items: [],
          errorCode: err.errorCode,
          message: err.message,
        },
      };
    }
    return {
      status: 502,
      payload: {
        ok: false,
        mode: input.mode,
        query: input.query,
        items: [],
        errorCode: 'UPSTREAM_ERROR',
        message: 'Could not reach YouTube Data API.',
      },
    };
  }
}

export async function handleResolveChannelRequest(options: {
  handle: unknown;
  clientIp: string;
  apiKey: string | undefined;
}): Promise<{
  status: number;
  payload: {
    ok: boolean;
    channelId?: string;
    label?: string;
    message?: string;
  };
}> {
  const raw = typeof options.handle === 'string' ? options.handle.trim() : '';
  const cleanHandle = raw.startsWith('@') ? raw.slice(1) : raw;
  if (!cleanHandle || !/^[A-Za-z0-9_.-]{2,60}$/.test(cleanHandle)) {
    return {
      status: 400,
      payload: { ok: false, message: 'Provide a valid YouTube @handle.' },
    };
  }

  const cleanApiKey = (options.apiKey ?? '').trim();
  if (!cleanApiKey) {
    return {
      status: 503,
      payload: {
        ok: false,
        message: 'YOUTUBE_API_KEY is not configured on the server; enter the UC... channel ID directly.',
      },
    };
  }

  const rate = checkRateLimit(`resolve:${options.clientIp || 'unknown'}`);
  if (!rate.allowed) {
    return {
      status: 429,
      payload: {
        ok: false,
        message: `Rate limit reached. Retry in ${rate.retryAfterSeconds}s.`,
      },
    };
  }

  try {
    const url = new URL('https://www.googleapis.com/youtube/v3/channels');
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('forHandle', cleanHandle);
    url.searchParams.set('key', cleanApiKey);

    const res = await fetch(url.toString());
    if (!res.ok) {
      return {
        status: 502,
        payload: {
          ok: false,
          message: 'Unable to resolve channel handle from YouTube right now.',
        },
      };
    }
    const data = (await res.json()) as {
      items?: Array<{ id?: string; snippet?: { title?: string } }>;
    };
    const match = data.items?.[0];
    if (!match?.id || !YOUTUBE_CHANNEL_ID_RE.test(match.id)) {
      return {
        status: 404,
        payload: {
          ok: false,
          message: `No channel found for @${cleanHandle}.`,
        },
      };
    }
    return {
      status: 200,
      payload: {
        ok: true,
        channelId: match.id,
        label: match.snippet?.title?.trim() || `@${cleanHandle}`,
      },
    };
  } catch {
    return {
      status: 502,
      payload: {
        ok: false,
        message: 'Network error while resolving channel handle.',
      },
    };
  }
}
