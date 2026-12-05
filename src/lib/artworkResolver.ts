import type { ArtworkSlotConfig, ArtworkSlotKey } from '../types/catalogue';
import { getYouTubeThumbnailUrl, isValidYouTubeVideoId } from './youtube';

export type ResolvedArtworkSource =
  | 'uploaded'
  | 'external'
  | 'youtube'
  | 'fallback';

export interface ArtworkCandidate {
  source: ResolvedArtworkSource;
  url: string;
  isLandscapeSource: boolean;
  /** True for 4:3 YouTube thumbnails (sddefault/hqdefault) that carry baked-in black top/bottom bars */
  hasLetterboxBars?: boolean;
}

export function isSafeExternalImageUrl(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Builds the ordered fallback chain for a given artwork slot:
 * 1. Custom uploaded override (IndexedDB object URL or exported relative path)
 * 2. Custom external HTTPS image URL
 * 3. Permitted original YouTube thumbnail (prioritizing true 16:9 HD maxresdefault -> sddefault -> hqdefault -> mqdefault)
 * 4. Branded editorial title-card fallback (when candidate list is exhausted)
 */
export function buildArtworkCandidateChain(params: {
  slot: ArtworkSlotKey;
  config?: ArtworkSlotConfig;
  uploadedObjectUrl?: string | null;
  fallbackVideoId?: string | null;
  secondaryFallbackVideoId?: string | null;
  failedUrls?: ReadonlySet<string>;
}): ArtworkCandidate[] {
  const {
    slot,
    config,
    uploadedObjectUrl,
    fallbackVideoId,
    secondaryFallbackVideoId,
    failedUrls,
  } = params;
  const candidates: ArtworkCandidate[] = [];
  const pushUnique = (candidate: ArtworkCandidate) => {
    if (!candidate.url) return;
    if (failedUrls && failedUrls.has(candidate.url)) return;
    if (candidates.some((c) => c.url === candidate.url)) return;
    candidates.push(candidate);
  };

  // Explicit branded fallback mode
  if (config?.mode === 'fallback') {
    return [];
  }

  // Tier 1: Uploaded override (IndexedDB object URL or exported relative path)
  if (config?.mode === 'uploaded') {
    if (uploadedObjectUrl) {
      pushUnique({
        source: 'uploaded',
        url: uploadedObjectUrl,
        isLandscapeSource: slot !== 'poster',
      });
    } else if (config.exportedPath && isSafeExternalImageUrl(config.exportedPath)) {
      pushUnique({
        source: 'uploaded',
        url: config.exportedPath,
        isLandscapeSource: slot !== 'poster',
      });
    }
  }

  // Tier 2: External HTTPS URL
  if (config?.mode === 'external' && isSafeExternalImageUrl(config.externalUrl)) {
    pushUnique({
      source: 'external',
      url: config.externalUrl!.trim(),
      isLandscapeSource: slot !== 'poster',
    });
  }

  // Also check exportedPath when mode is default (e.g. from static export)
  if (config?.exportedPath && isSafeExternalImageUrl(config.exportedPath)) {
    pushUnique({
      source: 'uploaded',
      url: config.exportedPath,
      isLandscapeSource: slot !== 'poster',
    });
  }

  const pushYouTubeQualities = (vid: string | null | undefined) => {
    if (!vid || !isValidYouTubeVideoId(vid)) return;
    const maxres = getYouTubeThumbnailUrl(vid, 'maxres');
    const sd = getYouTubeThumbnailUrl(vid, 'sd');
    const hq = getYouTubeThumbnailUrl(vid, 'hq');
    const mq = getYouTubeThumbnailUrl(vid, 'mq');

    if (maxres) {
      pushUnique({
        source: 'youtube',
        url: maxres,
        isLandscapeSource: true,
        hasLetterboxBars: false,
      });
    }
    if (sd) {
      pushUnique({
        source: 'youtube',
        url: sd,
        isLandscapeSource: true,
        hasLetterboxBars: true,
      });
    }
    if (hq) {
      pushUnique({
        source: 'youtube',
        url: hq,
        isLandscapeSource: true,
        hasLetterboxBars: true,
      });
    }
    if (mq) {
      pushUnique({
        source: 'youtube',
        url: mq,
        isLandscapeSource: true,
        hasLetterboxBars: false,
      });
    }
  };

  // Tier 3: Permitted original YouTube thumbnail (prioritizing HD maxres -> sd -> hq -> mq)
  pushYouTubeQualities(fallbackVideoId);

  // Tier 4: Verified reference/backup YouTube thumbnail when primary YouTube video ID is dead/404
  if (secondaryFallbackVideoId && secondaryFallbackVideoId !== fallbackVideoId) {
    pushYouTubeQualities(secondaryFallbackVideoId);
  }

  return candidates;
}

export function resolveActiveArtwork(params: {
  slot: ArtworkSlotKey;
  config?: ArtworkSlotConfig;
  uploadedObjectUrl?: string | null;
  fallbackVideoId?: string | null;
  secondaryFallbackVideoId?: string | null;
  failedUrls?: ReadonlySet<string>;
}): ArtworkCandidate | { source: 'fallback'; url: ''; isLandscapeSource: false; hasLetterboxBars: false } {
  const chain = buildArtworkCandidateChain(params);
  if (chain.length > 0) {
    return chain[0];
  }
  return { source: 'fallback', url: '', isLandscapeSource: false, hasLetterboxBars: false };
}
