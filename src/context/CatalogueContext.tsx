import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AppViewMode,
  HomepageConfig,
  NormalizedCatalogue,
  PersonalStoreState,
  RawCatalogueExport,
  StoredArtworkAsset,
  TitleRecord,
} from '../types/catalogue';
import {
  clearAllArtworkAssets,
  clearStudioDraft,
  getAllArtworkAssets,
  loadStudioDraft,
  saveStudioDraft,
} from '../lib/artworkDb';
import {
  createDefaultHomepageConfig,
  filterPublicCatalogue,
  getPrimaryKnownVideoId,
  normalizeRawCatalogue,
  SCHEMA_VERSION,
} from '../lib/catalogueAdapter';
import {
  clearAllHistory,
  createEmptyPersonalStore,
  loadPersonalStore,
  recordPlaybackProgress,
  removeHistoryEntry,
  restartVideoProgress,
  savePersonalStore,
  toggleWatchlistItem,
} from '../lib/storage';

/**
 * Compile-time build flag: in `npm run build:public` (VITE_ENABLE_STUDIO=false),
 * Vite replaces this with `false` and tree-shakes all Studio code & masterCatalogue.json out of the bundle.
 */
export const STUDIO_ENABLED: boolean = import.meta.env.VITE_ENABLE_STUDIO !== 'false';

interface CatalogueContextValue {
  studioEnabled: boolean;
  /** True only in strict build:public bundles; false in live interactive mode so direct YouTube videos play immediately */
  requireStrictApproval: boolean;
  isLoading: boolean;
  loadError: string | null;
  viewMode: AppViewMode;
  setViewMode: (mode: AppViewMode) => void;
  /** Catalogue active for public / preview viewing (filtered in public mode, all non-archived drafts in preview mode) */
  activeCatalogue: NormalizedCatalogue;
  /** Active homepage configuration */
  activeHomepage: HomepageConfig;
  /** Full local Studio draft catalogue (only populated when studioEnabled is true) */
  studioCatalogue: NormalizedCatalogue | null;
  studioHomepage: HomepageConfig | null;
  studioSavedAt: string | null;
  /** Object URLs for uploaded IndexedDB artwork blobs keyed by assetId */
  artworkUrlMap: Record<string, string>;
  /** Resolves real YouTube thumbnail video ID (direct video / episode / verified preview thumbnail) */
  getArtworkFallbackVideoId: (
    title: TitleRecord,
    explicitVideoId?: string | null
  ) => string | null;
  /** Secondary verified backup thumbnail video ID (used automatically if primary video thumbnail 404s) */
  getSecondaryArtworkVideoId: (title: TitleRecord) => string | null;
  /** Session-only broken artwork URLs to avoid retry loops */
  failedArtworkUrls: ReadonlySet<string>;
  markArtworkUrlFailed: (url: string) => void;
  /** Session-only unavailable video IDs from runtime YouTube errors (does not alter editorial approval) */
  sessionUnavailableVideos: ReadonlySet<string>;
  markVideoUnavailableForSession: (videoId: string) => void;
  /** Personal browser-local watchlist & history */
  personal: PersonalStoreState;
  toggleWatchlist: (contentId: string) => void;
  isInWatchlist: (contentId: string) => boolean;
  saveProgress: (input: {
    contentId: string;
    videoId: string;
    sourceId?: string;
    episodeId?: string;
    episodeLabel?: string;
    languageLabel?: string;
    positionSeconds: number;
    durationSeconds: number;
    ended?: boolean;
  }) => void;
  restartProgress: (contentId: string, videoId: string) => void;
  deleteHistoryItem: (key: string) => void;
  clearHistory: () => void;
  dismissRamadanBanner: () => void;
  /** Studio mutation actions */
  updateStudioState: (
    nextCatalogue: NormalizedCatalogue,
    nextHomepage?: HomepageConfig
  ) => Promise<void>;
  updateSingleTitle: (updated: TitleRecord) => Promise<void>;
  refreshArtworkUrls: () => Promise<void>;
  resetStudioToMaster: () => Promise<void>;
}

const EMPTY_CATALOGUE: NormalizedCatalogue = {
  schemaVersion: SCHEMA_VERSION,
  normalizedAt: '',
  publicationNote: 'Loading Deenflix catalogue...',
  isPublicExport: true,
  counts: {
    titles: 0,
    sources: 0,
    genreMappings: 0,
    collectionMappings: 0,
    taxonomy: 0,
  },
  titles: [],
  sources: [],
  taxonomy: [],
  genreMappings: [],
  collectionMappings: [],
};

const EMPTY_HOMEPAGE: HomepageConfig = {
  schemaVersion: SCHEMA_VERSION,
  hero: {
    enabled: true,
    featuredContentId: null,
    customHeadline: '',
    customSynopsis: '',
  },
  collections: [],
  ramadan: {
    enabled: true,
    bannerTitle: 'Ramadan Curated Viewing',
    bannerSubtitle:
      'Manually curated spiritual, historical, and educational selections for calm, purposeful watching.',
    thirtyDayEnabled: true,
    thirtyDaySlots: [],
    lastTenNightsEnabled: true,
    lastTenNightsTitleIds: [],
    eidEnabled: true,
    eidTitleIds: [],
  },
};

const CatalogueContext = createContext<CatalogueContextValue | null>(null);

export function CatalogueProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewMode, setViewModeState] = useState<AppViewMode>('public');

  const [publicCatalogue, setPublicCatalogue] = useState<NormalizedCatalogue>(EMPTY_CATALOGUE);
  const [publicHomepage, setPublicHomepage] = useState<HomepageConfig>(EMPTY_HOMEPAGE);

  const [studioCatalogue, setStudioCatalogue] = useState<NormalizedCatalogue | null>(null);
  const [studioHomepage, setStudioHomepage] = useState<HomepageConfig | null>(null);
  const [studioSavedAt, setStudioSavedAt] = useState<string | null>(null);

  const [artworkUrlMap, setArtworkUrlMap] = useState<Record<string, string>>({});
  const [verifiedArtworkMap, setVerifiedArtworkMap] = useState<Record<string, string>>({});
  const [failedArtworkUrls, setFailedArtworkUrls] = useState<Set<string>>(() => new Set());
  const [sessionUnavailableVideos, setSessionUnavailableVideos] = useState<Set<string>>(
    () => new Set()
  );

  const [personal, setPersonal] = useState<PersonalStoreState>(() => {
    try {
      return loadPersonalStore();
    } catch {
      return createEmptyPersonalStore();
    }
  });

  const refreshArtworkUrls = useCallback(async () => {
    if (!STUDIO_ENABLED) return;
    try {
      const assets: StoredArtworkAsset[] = await getAllArtworkAssets();
      setArtworkUrlMap((prev) => {
        Object.values(prev).forEach((url) => URL.revokeObjectURL(url));
        const next: Record<string, string> = {};
        for (const asset of assets) {
          next[asset.assetId] = URL.createObjectURL(asset.blob);
        }
        return next;
      });
    } catch {
      // IndexedDB unavailable; keep existing map
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setIsLoading(true);
      setLoadError(null);

      try {
        const [catRes, homeRes] = await Promise.all([
          fetch('/data/catalogue.public.json'),
          fetch('/data/homepage.json'),
        ]);

        let loadedPublicCat = EMPTY_CATALOGUE;
        let loadedPublicHome = EMPTY_HOMEPAGE;

        if (catRes.ok) {
          const parsedCat = (await catRes.json()) as NormalizedCatalogue;
          loadedPublicCat = filterPublicCatalogue(parsedCat);
        }
        if (homeRes.ok) {
          loadedPublicHome = (await homeRes.json()) as HomepageConfig;
        } else {
          loadedPublicHome = createDefaultHomepageConfig(loadedPublicCat);
        }

        if (!cancelled) {
          setPublicCatalogue(loadedPublicCat);
          setPublicHomepage(loadedPublicHome);
        }

        // Studio, master draft catalogue & verified preview thumbnails are ONLY loaded when VITE_ENABLE_STUDIO !== 'false'
        if (import.meta.env.VITE_ENABLE_STUDIO !== 'false') {
          const [savedDraft, verifiedThumbMod] = await Promise.all([
            loadStudioDraft(),
            import('../data/verifiedArtworkVideos.json').catch(() => ({ default: {} })),
          ]);
          if (!cancelled) {
            setVerifiedArtworkMap(
              (verifiedThumbMod.default as Record<string, string>) ?? {}
            );
          }
          if (savedDraft && savedDraft.catalogue && savedDraft.homepage) {
            if (!cancelled) {
              setStudioCatalogue(savedDraft.catalogue);
              setStudioHomepage(savedDraft.homepage);
              setStudioSavedAt(savedDraft.savedAt);
            }
          } else {
            const masterMod = await import('../data/masterCatalogue.json');
            const normalized = normalizeRawCatalogue(
              masterMod.default as unknown as RawCatalogueExport
            );
            const defaultHome = createDefaultHomepageConfig(normalized);
            if (!cancelled) {
              setStudioCatalogue(normalized);
              setStudioHomepage(defaultHome);
            }
          }
          if (!cancelled) {
            await refreshArtworkUrls();
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Failed to load Deenflix catalogue data.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, [refreshArtworkUrls]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(artworkUrlMap).forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setViewMode = useCallback((mode: AppViewMode) => {
    if (mode === 'draft-preview' && !STUDIO_ENABLED) {
      setViewModeState('public');
      return;
    }
    setViewModeState(mode);
  }, []);

  const markArtworkUrlFailed = useCallback((url: string) => {
    setFailedArtworkUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  const markVideoUnavailableForSession = useCallback((videoId: string) => {
    setSessionUnavailableVideos((prev) => {
      if (prev.has(videoId)) return prev;
      const next = new Set(prev);
      next.add(videoId);
      return next;
    });
  }, []);

  const updatePersonal = useCallback((updater: (prev: PersonalStoreState) => PersonalStoreState) => {
    setPersonal((prev) => {
      const next = updater(prev);
      savePersonalStore(next);
      return next;
    });
  }, []);

  const toggleWatchlist = useCallback(
    (contentId: string) => updatePersonal((prev) => toggleWatchlistItem(prev, contentId)),
    [updatePersonal]
  );

  const isInWatchlist = useCallback(
    (contentId: string) => personal.watchlist.some((w) => w.contentId === contentId),
    [personal.watchlist]
  );

  const saveProgress = useCallback(
    (input: {
      contentId: string;
      videoId: string;
      sourceId?: string;
      episodeId?: string;
      episodeLabel?: string;
      languageLabel?: string;
      positionSeconds: number;
      durationSeconds: number;
      ended?: boolean;
    }) => updatePersonal((prev) => recordPlaybackProgress(prev, input)),
    [updatePersonal]
  );

  const restartProgress = useCallback(
    (contentId: string, videoId: string) =>
      updatePersonal((prev) => restartVideoProgress(prev, contentId, videoId)),
    [updatePersonal]
  );

  const deleteHistoryItem = useCallback(
    (key: string) => updatePersonal((prev) => removeHistoryEntry(prev, key)),
    [updatePersonal]
  );

  const clearHistory = useCallback(
    () => updatePersonal((prev) => clearAllHistory(prev)),
    [updatePersonal]
  );

  const dismissRamadanBanner = useCallback(
    () => updatePersonal((prev) => ({ ...prev, dismissedRamadanBanner: true })),
    [updatePersonal]
  );

  const updateStudioState = useCallback(
    async (nextCatalogue: NormalizedCatalogue, nextHomepage?: HomepageConfig) => {
      if (!STUDIO_ENABLED) return;
      const resolvedHome = nextHomepage ?? studioHomepage ?? createDefaultHomepageConfig(nextCatalogue);
      setStudioCatalogue(nextCatalogue);
      setStudioHomepage(resolvedHome);
      try {
        const savedAt = await saveStudioDraft(nextCatalogue, resolvedHome);
        setStudioSavedAt(savedAt);
      } catch {
        // Keep in-memory state even if IndexedDB write fails
      }
    },
    [studioHomepage]
  );

  const updateSingleTitle = useCallback(
    async (updated: TitleRecord) => {
      if (!studioCatalogue) return;
      const exists = studioCatalogue.titles.some((t) => t.contentId === updated.contentId);
      const titles = exists
        ? studioCatalogue.titles.map((t) =>
            t.contentId === updated.contentId ? updated : t
          )
        : [updated, ...studioCatalogue.titles];
      const nextCat: NormalizedCatalogue = {
        ...studioCatalogue,
        titles,
        counts: { ...studioCatalogue.counts, titles: titles.length },
      };
      await updateStudioState(nextCat);
    },
    [studioCatalogue, updateStudioState]
  );

  const resetStudioToMaster = useCallback(async () => {
    if (import.meta.env.VITE_ENABLE_STUDIO === 'false') return;
    await clearStudioDraft();
    await clearAllArtworkAssets();
    const masterMod = await import('../data/masterCatalogue.json');
    const normalized = normalizeRawCatalogue(
      masterMod.default as unknown as RawCatalogueExport
    );
    const defaultHome = createDefaultHomepageConfig(normalized);
    setStudioCatalogue(normalized);
    setStudioHomepage(defaultHome);
    setStudioSavedAt(null);
    await refreshArtworkUrls();
  }, [refreshArtworkUrls]);

  // Compute active catalogue & homepage:
  // When Studio is enabled, serve the live working catalogue immediately so Home looks like Netflix
  // and reflects all Studio updates live. In strict build:public bundles, serve publicCatalogue only.
  const activeCatalogue = useMemo<NormalizedCatalogue>(() => {
    if (STUDIO_ENABLED && studioCatalogue) {
      return {
        ...studioCatalogue,
        titles: studioCatalogue.titles.filter((t) => !t.archived),
      };
    }
    return publicCatalogue;
  }, [studioCatalogue, publicCatalogue]);

  const activeHomepage = useMemo<HomepageConfig>(() => {
    if (STUDIO_ENABLED && studioHomepage) {
      return studioHomepage;
    }
    return publicHomepage;
  }, [studioHomepage, publicHomepage]);

  const requireStrictApproval = !STUDIO_ENABLED;

  const getArtworkFallbackVideoId = useCallback(
    (title: TitleRecord, explicitVideoId?: string | null): string | null => {
      if (explicitVideoId) return explicitVideoId;
      const direct = getPrimaryKnownVideoId(title, activeCatalogue.sources);
      if (direct) return direct;
      if (STUDIO_ENABLED) {
        return verifiedArtworkMap[title.contentId] ?? null;
      }
      return null;
    },
    [activeCatalogue.sources, verifiedArtworkMap]
  );

  const getSecondaryArtworkVideoId = useCallback(
    (title: TitleRecord): string | null => {
      if (STUDIO_ENABLED) {
        return verifiedArtworkMap[title.contentId] ?? null;
      }
      return null;
    },
    [verifiedArtworkMap]
  );

  const value = useMemo<CatalogueContextValue>(
    () => ({
      studioEnabled: STUDIO_ENABLED,
      requireStrictApproval,
      isLoading,
      loadError,
      viewMode,
      setViewMode,
      activeCatalogue,
      activeHomepage,
      studioCatalogue,
      studioHomepage,
      studioSavedAt,
      artworkUrlMap,
      getArtworkFallbackVideoId,
      getSecondaryArtworkVideoId,
      failedArtworkUrls,
      markArtworkUrlFailed,
      sessionUnavailableVideos,
      markVideoUnavailableForSession,
      personal,
      toggleWatchlist,
      isInWatchlist,
      saveProgress,
      restartProgress,
      deleteHistoryItem,
      clearHistory,
      dismissRamadanBanner,
      updateStudioState,
      updateSingleTitle,
      refreshArtworkUrls,
      resetStudioToMaster,
    }),
    [
      requireStrictApproval,
      isLoading,
      loadError,
      viewMode,
      setViewMode,
      activeCatalogue,
      activeHomepage,
      studioCatalogue,
      studioHomepage,
      studioSavedAt,
      artworkUrlMap,
      getArtworkFallbackVideoId,
      getSecondaryArtworkVideoId,
      failedArtworkUrls,
      markArtworkUrlFailed,
      sessionUnavailableVideos,
      markVideoUnavailableForSession,
      personal,
      toggleWatchlist,
      isInWatchlist,
      saveProgress,
      restartProgress,
      deleteHistoryItem,
      clearHistory,
      dismissRamadanBanner,
      updateStudioState,
      updateSingleTitle,
      refreshArtworkUrls,
      resetStudioToMaster,
    ]
  );

  return <CatalogueContext.Provider value={value}>{children}</CatalogueContext.Provider>;
}

export function useCatalogue(): CatalogueContextValue {
  const ctx = useContext(CatalogueContext);
  if (!ctx) {
    throw new Error('useCatalogue must be used inside a CatalogueProvider.');
  }
  return ctx;
}
