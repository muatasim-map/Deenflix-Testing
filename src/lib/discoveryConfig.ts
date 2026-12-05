import type {
  DiscoveredYouTubeVideo,
  DiscoveryMode,
  DiscoverySettings,
  SourceRecord,
  TitleRecord,
  TrustedChannelEntry,
} from '../types/catalogue';
import { getPrimaryKnownVideoId } from './catalogueAdapter';
import { normalizeSearchText } from './search';

export const DISCOVERY_STORAGE_KEY = 'deenflix_discovery_v1';
export const DISCOVERY_SCHEMA_VERSION = 1;

export const YOUTUBE_CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{20,}$/;

export const DISCOVERY_MODE_META: Record<
  DiscoveryMode,
  { label: string; shortLabel: string; description: string }
> = {
  'curated-only': {
    label: 'Curated only',
    shortLabel: 'Curated only',
    description: 'Search only the Deenflix curated catalogue without contacting YouTube.',
  },
  'trusted-channels': {
    label: 'Trusted channel discovery',
    shortLabel: 'Trusted channels',
    description:
      'Search vetted Islamic channels on YouTube alongside your curated catalogue (Default).',
  },
  'extended-filtered': {
    label: 'Extended filtered YouTube discovery',
    shortLabel: 'Extended YouTube',
    description:
      'Search embeddable YouTube videos broadly with strict SafeSearch, keyword, and blocked-channel filters.',
  },
};

export const STARTER_TRUSTED_CHANNELS: TrustedChannelEntry[] = [
  {
    channelId: 'UC3vHW2h22WE-pNi5WJtRIjg',
    label: 'Yaqeen Institute',
    enabled: true,
    notes: 'Islamic research, lectures, and Ramadan series',
  },
  {
    channelId: 'UCQHRLH8RQIrdGWMhf5heWiA',
    label: 'OnePath Network',
    enabled: true,
    notes: 'Islamic documentaries, reminders, and storytelling',
  },
  {
    channelId: 'UCTYNerRYjdiyRNR6LgRmOOQ',
    label: 'Qalby Etmaan',
    enabled: true,
    notes: 'Official humanitarian and educational Ramadan series',
  },
  {
    channelId: 'UCu7Lh_XhHndT5lG4wXvO-AQ',
    label: 'Bayyinah Institute',
    enabled: true,
    notes: 'Quranic Arabic and tafsir educational lectures',
  },
  {
    channelId: 'UCbf586J4g5Nf1bWd75BfR7g',
    label: 'MercifulServant',
    enabled: true,
    notes: 'Islamic reminders and historical narrations',
  },
  {
    channelId: 'UChlcduwnwGc8VPw9xIUXoEw',
    label: 'Islamic Educational Series Archive',
    enabled: true,
    notes: 'Featured Islamic series channel referenced in catalogue sources',
  },
  {
    channelId: 'UCTRGcT1KQVoQA1vdNLlbjhw',
    label: 'Seerah & History Series Channel',
    enabled: true,
    notes: 'Featured historical channel referenced in catalogue sources',
  },
];

export const DEFAULT_EXCLUDED_KEYWORDS: string[] = [
  'tiktok',
  'shorts compilation',
  'clickbait',
  'drama reaction',
  'gossip',
  'prank',
  'roast',
  'conspiracy',
  'leaked',
];

export const COMMON_REGION_OPTIONS = [
  { code: 'US', label: 'United States (US)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'AE', label: 'United Arab Emirates (AE)' },
  { code: 'SA', label: 'Saudi Arabia (SA)' },
  { code: 'MY', label: 'Malaysia (MY)' },
  { code: 'ID', label: 'Indonesia (ID)' },
  { code: 'AU', label: 'Australia (AU)' },
] as const;

export const COMMON_LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English (en)' },
  { code: 'ar', label: 'Arabic (ar)' },
  { code: 'ur', label: 'Urdu (ur)' },
  { code: 'tr', label: 'Turkish (tr)' },
  { code: 'ms', label: 'Malay (ms)' },
  { code: 'id', label: 'Indonesian (id)' },
  { code: 'fr', label: 'French (fr)' },
] as const;

export function createDefaultDiscoverySettings(): DiscoverySettings {
  return {
    schemaVersion: DISCOVERY_SCHEMA_VERSION,
    defaultMode: 'trusted-channels',
    trustedChannels: STARTER_TRUSTED_CHANNELS.map((c) => ({ ...c })),
    blockedChannelIds: [],
    excludedKeywords: [...DEFAULT_EXCLUDED_KEYWORDS],
    regionCode: 'US',
    relevanceLanguage: 'en',
    maxResults: 18,
  };
}

export function isValidDiscoveryMode(value: unknown): value is DiscoveryMode {
  return (
    value === 'curated-only' ||
    value === 'trusted-channels' ||
    value === 'extended-filtered'
  );
}

export function isValidYouTubeChannelId(channelId: string | undefined | null): boolean {
  if (!channelId) return false;
  return YOUTUBE_CHANNEL_ID_RE.test(channelId.trim());
}

/**
 * Extracts either a direct UC... channel ID or a @handle from raw input or YouTube channel URL.
 */
export function parseChannelInput(raw: string): {
  kind: 'id' | 'handle' | 'invalid';
  value: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'invalid', value: '' };

  if (isValidYouTubeChannelId(trimmed)) {
    return { kind: 'id', value: trimmed };
  }

  if (trimmed.startsWith('@') && trimmed.length >= 3 && !/\s/.test(trimmed)) {
    return { kind: 'handle', value: trimmed };
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (!host.includes('youtube.com')) {
      return { kind: 'invalid', value: '' };
    }
    const channelMatch = url.pathname.match(/\/channel\/(UC[A-Za-z0-9_-]{20,})/);
    if (channelMatch) {
      return { kind: 'id', value: channelMatch[1] };
    }
    const handleMatch = url.pathname.match(/\/(@[^/]+)/);
    if (handleMatch) {
      return { kind: 'handle', value: decodeURIComponent(handleMatch[1]) };
    }
  } catch {
    // not a URL
  }

  return { kind: 'invalid', value: '' };
}

export function sanitizeDiscoverySettings(raw: unknown): DiscoverySettings {
  const defaults = createDefaultDiscoverySettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const defaultMode: DiscoveryMode = isValidDiscoveryMode(obj.defaultMode)
    ? obj.defaultMode
    : defaults.defaultMode;

  const trustedChannels: TrustedChannelEntry[] = [];
  const seenIds = new Set<string>();
  if (Array.isArray(obj.trustedChannels)) {
    for (const item of obj.trustedChannels) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.channelId === 'string' ? rec.channelId.trim() : '';
      if (!isValidYouTubeChannelId(id) || seenIds.has(id)) continue;
      seenIds.add(id);
      trustedChannels.push({
        channelId: id,
        label:
          typeof rec.label === 'string' && rec.label.trim()
            ? rec.label.trim().slice(0, 80)
            : id,
        enabled: typeof rec.enabled === 'boolean' ? rec.enabled : true,
        notes: typeof rec.notes === 'string' ? rec.notes.trim().slice(0, 140) : undefined,
      });
    }
  }

  const blockedChannelIds: string[] = [];
  const seenBlocked = new Set<string>();
  if (Array.isArray(obj.blockedChannelIds)) {
    for (const id of obj.blockedChannelIds) {
      if (typeof id !== 'string') continue;
      const clean = id.trim();
      if (isValidYouTubeChannelId(clean) && !seenBlocked.has(clean)) {
        seenBlocked.add(clean);
        blockedChannelIds.push(clean);
      }
    }
  }

  const excludedKeywords: string[] = [];
  const seenKw = new Set<string>();
  if (Array.isArray(obj.excludedKeywords)) {
    for (const kw of obj.excludedKeywords) {
      if (typeof kw !== 'string') continue;
      const clean = kw.trim().toLowerCase().slice(0, 60);
      if (clean && !seenKw.has(clean)) {
        seenKw.add(clean);
        excludedKeywords.push(clean);
      }
    }
  }

  const regionCode =
    typeof obj.regionCode === 'string' && /^[A-Za-z]{2}$/.test(obj.regionCode.trim())
      ? obj.regionCode.trim().toUpperCase()
      : defaults.regionCode;

  const relevanceLanguage =
    typeof obj.relevanceLanguage === 'string' && /^[A-Za-z]{2,3}$/.test(obj.relevanceLanguage.trim())
      ? obj.relevanceLanguage.trim().toLowerCase()
      : defaults.relevanceLanguage;

  const maxResults =
    typeof obj.maxResults === 'number' && Number.isFinite(obj.maxResults)
      ? Math.max(6, Math.min(30, Math.round(obj.maxResults)))
      : defaults.maxResults;

  return {
    schemaVersion: DISCOVERY_SCHEMA_VERSION,
    defaultMode,
    trustedChannels:
      Array.isArray(obj.trustedChannels) ? trustedChannels : defaults.trustedChannels,
    blockedChannelIds,
    excludedKeywords:
      Array.isArray(obj.excludedKeywords) ? excludedKeywords : defaults.excludedKeywords,
    regionCode,
    relevanceLanguage,
    maxResults,
  };
}

export function loadDiscoverySettings(storage?: Storage): DiscoverySettings {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return createDefaultDiscoverySettings();
  try {
    const raw = store.getItem(DISCOVERY_STORAGE_KEY);
    if (!raw) return createDefaultDiscoverySettings();
    return sanitizeDiscoverySettings(JSON.parse(raw));
  } catch {
    return createDefaultDiscoverySettings();
  }
}

export function saveDiscoverySettings(
  settings: DiscoverySettings,
  storage?: Storage
): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return false;
  try {
    const clean = sanitizeDiscoverySettings(settings);
    store.setItem(DISCOVERY_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function exportDiscoverySettingsJson(settings: DiscoverySettings): string {
  return JSON.stringify(
    {
      ...sanitizeDiscoverySettings(settings),
      exportedAt: new Date().toISOString(),
    },
    null,
    2
  );
}

export function parseDiscoverySettingsImport(rawJson: string): {
  valid: boolean;
  settings?: DiscoverySettings;
  error?: string;
} {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, error: 'Invalid discovery configuration JSON object.' };
    }
    const obj = parsed as Record<string, unknown>;
    if (
      !Array.isArray(obj.trustedChannels) &&
      !isValidDiscoveryMode(obj.defaultMode)
    ) {
      return {
        valid: false,
        error: 'JSON file does not look like a Deenflix discovery configuration.',
      };
    }
    return { valid: true, settings: sanitizeDiscoverySettings(parsed) };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Malformed JSON.',
    };
  }
}

/**
 * Annotates discovered YouTube videos against the local Deenflix catalogue to detect
 * duplicate video IDs or closely matching titles without auto-removing external results.
 */
export function annotateCatalogueDuplicates(
  videos: DiscoveredYouTubeVideo[],
  titles: TitleRecord[],
  sources: SourceRecord[]
): DiscoveredYouTubeVideo[] {
  const byVideoId = new Map<string, TitleRecord>();
  const byNormalizedTitle = new Map<string, TitleRecord>();

  for (const title of titles) {
    const primaryVid = getPrimaryKnownVideoId(title, sources);
    if (primaryVid && !byVideoId.has(primaryVid)) {
      byVideoId.set(primaryVid, title);
    }
    for (const src of sources) {
      if (src.contentId === title.contentId && src.videoId && !byVideoId.has(src.videoId)) {
        byVideoId.set(src.videoId, title);
      }
    }
    for (const season of title.seasons) {
      for (const ep of season.episodes) {
        if (ep.videoId && !byVideoId.has(ep.videoId)) {
          byVideoId.set(ep.videoId, title);
        }
      }
    }
    const norm = normalizeSearchText(title.displayTitle);
    if (norm.length >= 4 && !byNormalizedTitle.has(norm)) {
      byNormalizedTitle.set(norm, title);
    }
  }

  return videos.map((video) => {
    const exactMatch = byVideoId.get(video.videoId);
    if (exactMatch) {
      return {
        ...video,
        alreadyInCatalogue: true,
        matchingTitleSlug: exactMatch.slug,
        matchingTitleDisplay: exactMatch.displayTitle,
      };
    }
    const normVideoTitle = normalizeSearchText(video.title);
    let titleMatch: TitleRecord | undefined;
    if (normVideoTitle) {
      titleMatch = byNormalizedTitle.get(normVideoTitle);
    }
    if (titleMatch) {
      return {
        ...video,
        alreadyInCatalogue: true,
        matchingTitleSlug: titleMatch.slug,
        matchingTitleDisplay: titleMatch.displayTitle,
      };
    }
    return {
      ...video,
      alreadyInCatalogue: false,
      matchingTitleSlug: undefined,
      matchingTitleDisplay: undefined,
    };
  });
}
