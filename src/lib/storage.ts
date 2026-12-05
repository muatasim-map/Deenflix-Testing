import type {
  PersonalStoreState,
  WatchProgressEntry,
  WatchlistEntry,
} from '../types/catalogue';

export const PERSONAL_STORAGE_KEY = 'deenflix_personal_v1';
export const PERSONAL_SCHEMA_VERSION = 1;
export const MAX_HISTORY_ENTRIES = 200;
export const COMPLETION_THRESHOLD = 0.95; // 95% watched counts as completed

export function createEmptyPersonalStore(): PersonalStoreState {
  return {
    schemaVersion: PERSONAL_SCHEMA_VERSION,
    watchlist: [],
    history: [],
    dismissedRamadanBanner: false,
  };
}

export function makeProgressKey(contentId: string, videoId: string): string {
  return `${contentId.trim().toUpperCase()}::${videoId.trim()}`;
}

function isValidWatchlistEntry(item: unknown): item is WatchlistEntry {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Record<string, unknown>;
  return typeof rec.contentId === 'string' && rec.contentId.trim().length > 0;
}

function isValidProgressEntry(item: unknown): item is WatchProgressEntry {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Record<string, unknown>;
  return (
    typeof rec.key === 'string' &&
    typeof rec.contentId === 'string' &&
    typeof rec.videoId === 'string' &&
    rec.videoId.trim().length > 0 &&
    typeof rec.positionSeconds === 'number' &&
    Number.isFinite(rec.positionSeconds) &&
    rec.positionSeconds >= 0 &&
    typeof rec.durationSeconds === 'number' &&
    Number.isFinite(rec.durationSeconds) &&
    rec.durationSeconds > 0
  );
}

/**
 * Safely reads personal watchlist & history from LocalStorage.
 * Recovers cleanly from corrupted JSON or invalid schemas without crashing.
 */
export function loadPersonalStore(storage?: Storage): PersonalStoreState {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return createEmptyPersonalStore();

  try {
    const raw = store.getItem(PERSONAL_STORAGE_KEY);
    if (!raw) return createEmptyPersonalStore();

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return createEmptyPersonalStore();
    }

    const obj = parsed as Record<string, unknown>;
    const watchlist = Array.isArray(obj.watchlist)
      ? obj.watchlist.filter(isValidWatchlistEntry).map((w) => ({
          contentId: w.contentId.trim(),
          addedAt: typeof w.addedAt === 'string' ? w.addedAt : new Date().toISOString(),
        }))
      : [];

    const history = Array.isArray(obj.history)
      ? obj.history
          .filter(isValidProgressEntry)
          .slice(0, MAX_HISTORY_ENTRIES)
          .map((h) => ({
            ...h,
            positionSeconds: clampPosition(h.positionSeconds, h.durationSeconds),
            percentComplete: computePercent(h.positionSeconds, h.durationSeconds),
          }))
      : [];

    return {
      schemaVersion: PERSONAL_SCHEMA_VERSION,
      watchlist,
      history,
      dismissedRamadanBanner: Boolean(obj.dismissedRamadanBanner),
    };
  } catch {
    return createEmptyPersonalStore();
  }
}

export function savePersonalStore(
  state: PersonalStoreState,
  storage?: Storage
): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return false;
  try {
    const bounded: PersonalStoreState = {
      ...state,
      schemaVersion: PERSONAL_SCHEMA_VERSION,
      history: state.history.slice(0, MAX_HISTORY_ENTRIES),
    };
    store.setItem(PERSONAL_STORAGE_KEY, JSON.stringify(bounded));
    return true;
  } catch {
    return false;
  }
}

export function clampPosition(positionSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(positionSeconds) || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(positionSeconds, durationSeconds));
}

export function computePercent(positionSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  const clamped = clampPosition(positionSeconds, durationSeconds);
  return Math.round((clamped / durationSeconds) * 100);
}

export function toggleWatchlistItem(
  state: PersonalStoreState,
  contentId: string
): PersonalStoreState {
  const exists = state.watchlist.some((w) => w.contentId === contentId);
  const watchlist = exists
    ? state.watchlist.filter((w) => w.contentId !== contentId)
    : [{ contentId, addedAt: new Date().toISOString() }, ...state.watchlist];
  return { ...state, watchlist };
}

/**
 * Records verified playback progress against a specific (contentId, videoId) pair.
 * Refuses invalid/zero durations so buffering or failed players never fabricate history.
 */
export function recordPlaybackProgress(
  state: PersonalStoreState,
  input: {
    contentId: string;
    videoId: string;
    sourceId?: string;
    episodeId?: string;
    episodeLabel?: string;
    languageLabel?: string;
    positionSeconds: number;
    durationSeconds: number;
    ended?: boolean;
  }
): PersonalStoreState {
  if (
    !input.contentId ||
    !input.videoId ||
    !Number.isFinite(input.durationSeconds) ||
    input.durationSeconds < 5 ||
    !Number.isFinite(input.positionSeconds) ||
    input.positionSeconds < 0
  ) {
    return state;
  }

  const clampedPos = clampPosition(input.positionSeconds, input.durationSeconds);
  const ratio = clampedPos / input.durationSeconds;
  const completed = Boolean(input.ended || ratio >= COMPLETION_THRESHOLD);
  const key = makeProgressKey(input.contentId, input.videoId);

  const entry: WatchProgressEntry = {
    key,
    contentId: input.contentId,
    videoId: input.videoId,
    sourceId: input.sourceId,
    episodeId: input.episodeId,
    episodeLabel: input.episodeLabel,
    languageLabel: input.languageLabel,
    positionSeconds: completed ? input.durationSeconds : clampedPos,
    durationSeconds: input.durationSeconds,
    percentComplete: completed ? 100 : computePercent(clampedPos, input.durationSeconds),
    completed,
    updatedAt: new Date().toISOString(),
  };

  const remaining = state.history.filter((h) => h.key !== key);
  return {
    ...state,
    history: [entry, ...remaining].slice(0, MAX_HISTORY_ENTRIES),
  };
}

export function getResumePositionForVideo(
  state: PersonalStoreState,
  contentId: string,
  videoId: string
): number {
  const key = makeProgressKey(contentId, videoId);
  const entry = state.history.find((h) => h.key === key);
  if (!entry || entry.completed) return 0;
  // Don't resume in the final 5 seconds
  if (entry.durationSeconds - entry.positionSeconds <= 5) return 0;
  return clampPosition(entry.positionSeconds, entry.durationSeconds);
}

export function getLatestProgressForTitle(
  state: PersonalStoreState,
  contentId: string
): WatchProgressEntry | undefined {
  return state.history.find((h) => h.contentId === contentId);
}

export function restartVideoProgress(
  state: PersonalStoreState,
  contentId: string,
  videoId: string
): PersonalStoreState {
  const key = makeProgressKey(contentId, videoId);
  return {
    ...state,
    history: state.history.map((h) =>
      h.key === key
        ? {
            ...h,
            positionSeconds: 0,
            percentComplete: 0,
            completed: false,
            updatedAt: new Date().toISOString(),
          }
        : h
    ),
  };
}

export function removeHistoryEntry(
  state: PersonalStoreState,
  key: string
): PersonalStoreState {
  return {
    ...state,
    history: state.history.filter((h) => h.key !== key),
  };
}

export function clearAllHistory(state: PersonalStoreState): PersonalStoreState {
  return {
    ...state,
    history: [],
  };
}

export function formatTimestamp(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const secs = Math.floor(totalSeconds);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
