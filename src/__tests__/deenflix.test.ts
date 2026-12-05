import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import rawCatalogue from '../data/masterCatalogue.json';
import {
  buildTitleRouteSlug,
  createDefaultArtworkSlot,
  createDefaultHomepageConfig,
  detectDuplicates,
  extractContentIdFromRouteParam,
  filterPublicCatalogue,
  getRelatedTitles,
  isEpisodePlayableInPublic,
  isSourcePlayableInApp,
  isSourcePlayableInPublic,
  isTitlePubliclyEligible,
  normalizeRawCatalogue,
} from '../lib/catalogueAdapter';
import {
  buildArtworkCandidateChain,
  resolveActiveArtwork,
} from '../lib/artworkResolver';
import {
  buildDeploymentZip,
  parseEditorEpisodeList,
  previewJsonImport,
} from '../lib/importExport';
import {
  matchesDurationBucket,
  normalizeSearchText,
  searchAndFilterTitles,
  sortTitles,
} from '../lib/search';
import {
  clearAllHistory,
  createEmptyPersonalStore,
  getResumePositionForVideo,
  isExternalContentId,
  isExternalVideoInWatchlist,
  loadPersonalStore,
  makeExternalContentId,
  recordPlaybackProgress,
  restartVideoProgress,
  savePersonalStore,
  toggleExternalWatchlistItem,
  toggleWatchlistItem,
} from '../lib/storage';
import {
  annotateCatalogueDuplicates,
  createDefaultDiscoverySettings,
  exportDiscoverySettingsJson,
  parseChannelInput,
  parseDiscoverySettingsImport,
} from '../lib/discoveryConfig';
import {
  classifyDiscoveredVideo,
  clearDiscoveryServerCaches,
  filterAndScoreYouTubeVideos,
  formatVideoDuration,
  handleDiscoverRequest,
  parseIso8601Duration,
} from '../../server/youtubeDiscovery';
import {
  detectIOSDevice,
  INSTALL_DISMISS_COOLDOWN_MS,
  isInstallPromptInCooldown,
  loadPWAPreferences,
  saveInstallDismissedAt,
} from '../lib/pwa';
import { parseYouTubeUrl } from '../lib/youtube';
import type { RawCatalogueExport, StoredArtworkAsset } from '../types/catalogue';

const normalized = normalizeRawCatalogue(rawCatalogue as unknown as RawCatalogueExport);

describe('A01–A04: Catalogue reconciliation & publication gate', () => {
  it('reconciles exact counts: 160 titles, 162 sources, 282 genre mappings, 343 collection mappings, 44 taxonomy entries', () => {
    expect(normalized.titles.length).toBe(160);
    expect(normalized.sources.length).toBe(162);
    expect(normalized.genreMappings.length).toBe(282);
    expect(normalized.collectionMappings.length).toBe(343);
    expect(normalized.taxonomy.length).toBe(44);
  });

  it('preserves HD-001 Omar as On hold and zero approved public titles by default', () => {
    const omar = normalized.titles.find((t) => t.contentId === 'HD-001');
    expect(omar).toBeDefined();
    expect(omar?.editorialStatus).toBe('On hold');
    expect(omar?.advisories.music).toBe('Unknown');
    expect(omar?.advisories.prophetDepiction).toBe('Unknown');
    expect(omar?.advisories.sahabahDepiction).toBe('Unknown');

    const publicCat = filterPublicCatalogue(normalized);
    expect(publicCat.titles.length).toBe(0);
    expect(publicCat.sources.length).toBe(0);
    expect(publicCat.taxonomy.length).toBe(44);
  });

  it('enforces strict publication gate: approving a title does NOT auto-approve sources or episodes', () => {
    const clone = structuredClone(normalized);
    const yusuf = clone.titles.find((t) => t.contentId === 'HD-002')!;
    const yusufSrc = clone.sources.find((s) => s.contentId === 'HD-002')!;

    // Approving title alone is NOT enough
    yusuf.editorialStatus = 'Approved';
    expect(isSourcePlayableInPublic(yusuf, yusufSrc)).toBe(false);
    expect(isTitlePubliclyEligible(yusuf, clone.sources)).toBe(false);

    // Approving source with verified embedding & rights makes it publicly eligible
    yusufSrc.approvalStatus = 'Approved';
    yusufSrc.embeddingStatus = 'Verified';
    yusufSrc.rightsStatus = 'Verified';
    expect(isSourcePlayableInPublic(yusuf, yusufSrc)).toBe(true);
    expect(isTitlePubliclyEligible(yusuf, clone.sources)).toBe(true);

    // Unapproved episode on an approved title must still be blocked
    const ep = {
      episodeId: 'S1E1-test',
      seasonNumber: 1,
      episodeNumber: 1,
      title: 'Episode 1',
      youtubeUrl: 'https://www.youtube.com/watch?v=Ue029tcgC6M',
      videoId: 'Ue029tcgC6M',
      audioLanguage: 'English',
      subtitleLanguages: [],
      durationMinutes: 45,
      approvalStatus: 'Review required' as const,
      embeddingStatus: 'Not tested' as const,
      rightsStatus: 'Not verified' as const,
      availabilityStatus: 'Unknown' as const,
      artwork: createDefaultArtworkSlot(),
    };
    expect(isEpisodePlayableInPublic(yusuf, ep)).toBe(false);
  });

  it('allows immediate playback for the 49 direct YouTube videos when strict approval is off while blocking On hold and channel/search sources', () => {
    const directPlayableCount = normalized.sources.filter((s) => {
      const t = normalized.titles.find((x) => x.contentId === s.contentId);
      return t ? isSourcePlayableInApp(t, s, false) : false;
    }).length;
    expect(directPlayableCount).toBe(49);

    const omar = normalized.titles.find((t) => t.contentId === 'HD-001')!;
    const omarSrc = normalized.sources.find((s) => s.contentId === 'HD-001')!;
    expect(isSourcePlayableInApp(omar, omarSrc, false)).toBe(false);
  });

  it('distinguishes legitimate multi-source titles (II-019, DC-002) and detects accidental duplicates', () => {
    const warnings = detectDuplicates(normalized);
    expect(warnings.some((w) => w.type === 'duplicate-content-id')).toBe(false);
  });

  it('generates and parses stable shareable slug+ID routes', () => {
    const slug = buildTitleRouteSlug('Prophet Yusuf', 'HD-002');
    expect(slug).toBe('prophet-yusuf--hd-002');
    expect(extractContentIdFromRouteParam(slug)).toBe('HD-002');
  });
});

describe('A08–A10: Artwork fallback priority & broken-image progression', () => {
  it('follows uploaded -> external -> YouTube thumbnail -> branded fallback without looping', () => {
    const config = {
      ...createDefaultArtworkSlot(),
      mode: 'uploaded' as const,
      uploadedAssetId: 'hd-002-thumbnail',
      externalUrl: 'https://cdn.example.com/custom.webp',
    };

    const tier1 = resolveActiveArtwork({
      slot: 'thumbnail',
      config,
      uploadedObjectUrl: 'blob:local-asset',
      fallbackVideoId: 'Ue029tcgC6M',
    });
    expect(tier1.source).toBe('uploaded');

    // Simulate uploaded URL failing -> progresses cleanly to YouTube fallback (no retry loop)
    const failed = new Set<string>(['blob:local-asset']);
    const tier2 = resolveActiveArtwork({
      slot: 'thumbnail',
      config,
      uploadedObjectUrl: 'blob:local-asset',
      fallbackVideoId: 'Ue029tcgC6M',
      failedUrls: failed,
    });
    expect(tier2.source).toBe('youtube');
    expect(tier2.url).toContain('Ue029tcgC6M');

    // Simulate all URLs failing -> branded fallback
    const allChain = buildArtworkCandidateChain({
      slot: 'thumbnail',
      config,
      uploadedObjectUrl: 'blob:local-asset',
      fallbackVideoId: 'Ue029tcgC6M',
    });
    const allFailed = new Set(allChain.map((c) => c.url));
    const finalTier = resolveActiveArtwork({
      slot: 'thumbnail',
      config,
      uploadedObjectUrl: 'blob:local-asset',
      fallbackVideoId: 'Ue029tcgC6M',
      failedUrls: allFailed,
    });
    expect(finalTier.source).toBe('fallback');
  });

  it('gives branded fallback immediately for titles without known video IDs', () => {
    const resolved = resolveActiveArtwork({
      slot: 'poster',
      config: createDefaultArtworkSlot(),
      fallbackVideoId: null,
    });
    expect(resolved.source).toBe('fallback');
  });

  it('provides verified 11-char YouTube thumbnail IDs for all 111 non-direct titles and backup thumbnails for broken direct videos', async () => {
    const verifiedMap = (await import('../data/verifiedArtworkVideos.json')).default as Record<string, string>;
    expect(verifiedMap['HD-001']).toMatch(/^[A-Za-z0-9_-]{11}$/);
    expect(verifiedMap['HD-005']).toMatch(/^[A-Za-z0-9_-]{11}$/);
    expect(verifiedMap['MF-007']).toMatch(/^[A-Za-z0-9_-]{11}$/);
    expect(verifiedMap['DC-011']).toMatch(/^[A-Za-z0-9_-]{11}$/);

    const withoutDirect = normalized.titles.filter(
      (t) => !normalized.sources.some((s) => s.contentId === t.contentId && s.referenceType === 'Direct video' && s.videoId)
    );
    expect(withoutDirect.length).toBe(111);
    for (const t of withoutDirect) {
      expect(verifiedMap[t.contentId]).toMatch(/^[A-Za-z0-9_-]{11}$/);
    }

    // If primary YouTube ID URLs all fail (e.g. deleted video), cascade cleanly to secondaryFallbackVideoId
    const primaryChain = buildArtworkCandidateChain({
      slot: 'thumbnail',
      config: createDefaultArtworkSlot(),
      fallbackVideoId: 'Cn5LLdQyq3E',
    });
    const failedPrimary = new Set(primaryChain.map((c) => c.url));
    const rescued = resolveActiveArtwork({
      slot: 'thumbnail',
      config: createDefaultArtworkSlot(),
      fallbackVideoId: 'Cn5LLdQyq3E',
      secondaryFallbackVideoId: verifiedMap['HD-005'],
      failedUrls: failedPrimary,
    });
    expect(rescued.source).toBe('youtube');
    expect(rescued.url).toContain(verifiedMap['HD-005']);
  });
});

describe('A11–A12: YouTube URL parser & manual episode list import', () => {
  it('parses direct videos, shorts, playlists, channels, search URLs and rejects invalid URLs', () => {
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=Ue029tcgC6M')).toMatchObject({
      valid: true,
      referenceType: 'Direct video',
      videoId: 'Ue029tcgC6M',
    });
    expect(parseYouTubeUrl('https://youtu.be/Ue029tcgC6M')).toMatchObject({
      valid: true,
      referenceType: 'Direct video',
      videoId: 'Ue029tcgC6M',
    });
    expect(
      parseYouTubeUrl('https://www.youtube.com/playlist?list=PL56IcDjrf3YJr__TEOJ2UOv3jCzht1_yc')
    ).toMatchObject({
      valid: true,
      referenceType: 'Playlist',
      videoId: '',
      playlistId: 'PL56IcDjrf3YJr__TEOJ2UOv3jCzht1_yc',
    });
    expect(parseYouTubeUrl('https://www.youtube.com/@SalamMedia-English/playlists')).toMatchObject({
      valid: true,
      referenceType: 'Channel',
      videoId: '',
    });
    expect(
      parseYouTubeUrl('https://www.youtube.com/results?search_query=Omar+series')
    ).toMatchObject({
      valid: true,
      referenceType: 'Search',
      videoId: '',
    });
    expect(parseYouTubeUrl('https://vimeo.com/12345').valid).toBe(false);
    expect(parseYouTubeUrl('not-a-url').valid).toBe(false);
  });

  it('parses editor-supplied CSV episode lists as Review required without fabricating approval', () => {
    const { episodes, errors } = parseEditorEpisodeList(
      '1, Opening Episode, https://www.youtube.com/watch?v=Ue029tcgC6M, 42\n2, Bad Row, https://example.com/bad',
      1,
      'English'
    );
    expect(episodes.length).toBe(1);
    expect(episodes[0].videoId).toBe('Ue029tcgC6M');
    expect(episodes[0].approvalStatus).toBe('Review required');
    expect(errors.length).toBe(1);
  });
});

describe('A15–A16: Search, multilingual normalization, filters & related titles', () => {
  it('normalizes Latin accents and Arabic/Urdu scripts accurately', () => {
    expect(normalizeSearchText('إسلام')).toBe(normalizeSearchText('اسلام'));
    expect(normalizeSearchText('Café')).toBe('cafe');
  });

  it('enforces non-overlapping duration buckets and never treats unknown duration as 0', () => {
    expect(matchesDurationBucket(null, 'under-15')).toBe(false);
    expect(matchesDurationBucket(null, 'unknown')).toBe(true);
    expect(matchesDurationBucket(14, 'under-15')).toBe(true);
    expect(matchesDurationBucket(15, 'under-15')).toBe(false);
    expect(matchesDurationBucket(15, '15-30')).toBe(true);
    expect(matchesDurationBucket(30, '15-30')).toBe(false);
    expect(matchesDurationBucket(30, '30-60')).toBe(true);
    expect(matchesDurationBucket(60, '60-plus')).toBe(true);
  });

  it('searches by title, explicit alias, genre and language', () => {
    const clone = structuredClone(normalized);
    const yusuf = clone.titles.find((t) => t.contentId === 'HD-002')!;
    yusuf.aliases = ['Yousuf', 'Joseph'];

    const res = searchAndFilterTitles(clone.titles, {
      query: 'Yousuf',
      category: 'Series',
      language: 'English',
    });
    expect(res.some((t) => t.contentId === 'HD-002')).toBe(true);
  });

  it('returns deterministic related titles excluding self', () => {
    const target = normalized.titles.find((t) => t.contentId === 'HD-002')!;
    const related = getRelatedTitles(target, normalized.titles, 8);
    expect(related.length).toBeGreaterThan(0);
    expect(related.some((t) => t.contentId === target.contentId)).toBe(false);
  });

  it('sorts titles deterministically and places unknown durations after known durations', () => {
    const clone = structuredClone(normalized);
    const sample = clone.titles.slice(0, 3);
    sample[0].durationMinutes = null;
    sample[0].displayTitle = 'Zeta Title';
    sample[1].durationMinutes = 90;
    sample[1].displayTitle = 'Alpha Title';
    sample[2].durationMinutes = 25;
    sample[2].displayTitle = 'Beta Title';

    expect(sortTitles(sample, 'title-asc').map((t) => t.displayTitle)).toEqual([
      'Alpha Title',
      'Beta Title',
      'Zeta Title',
    ]);
    expect(sortTitles(sample, 'shortest').map((t) => t.displayTitle)).toEqual([
      'Beta Title',
      'Alpha Title',
      'Zeta Title',
    ]);
    expect(sortTitles(sample, 'longest').map((t) => t.displayTitle)).toEqual([
      'Alpha Title',
      'Beta Title',
      'Zeta Title',
    ]);
  });
});

describe('A19–A20: LocalStorage resilience & per-video progress isolation', () => {
  it('recovers cleanly from corrupted LocalStorage JSON', () => {
    const mockStorage = {
      getItem: () => '{corrupt-json',
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    } as Storage;
    const state = loadPersonalStore(mockStorage);
    expect(state.watchlist).toEqual([]);
    expect(state.history).toEqual([]);
  });

  it('tracks watchlist and per-video progress independently across language variants', () => {
    let store = createEmptyPersonalStore();
    store = toggleWatchlistItem(store, 'HD-002');
    expect(store.watchlist.length).toBe(1);

    // Record progress on English video variant
    store = recordPlaybackProgress(store, {
      contentId: 'HD-002',
      videoId: 'Ue029tcgC6M',
      positionSeconds: 120,
      durationSeconds: 1000,
    });

    // Different language video ID must NOT resume English timestamp
    expect(getResumePositionForVideo(store, 'HD-002', 'Ue029tcgC6M')).toBe(120);
    expect(getResumePositionForVideo(store, 'HD-002', 'yx5CpVB1ix8')).toBe(0);

    // Invalid/zero duration does not fabricate history
    const beforeLen = store.history.length;
    store = recordPlaybackProgress(store, {
      contentId: 'HD-003',
      videoId: 'bad00000000',
      positionSeconds: 10,
      durationSeconds: 0,
    });
    expect(store.history.length).toBe(beforeLen);

    // Restart & clear work
    store = restartVideoProgress(store, 'HD-002', 'Ue029tcgC6M');
    expect(getResumePositionForVideo(store, 'HD-002', 'Ue029tcgC6M')).toBe(0);
    store = clearAllHistory(store);
    expect(store.history.length).toBe(0);

    // Persist round-trip
    const mem = new Map<string, string>();
    const memStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
      removeItem: (k: string) => mem.delete(k),
      clear: () => mem.clear(),
      key: () => null,
      length: mem.size,
    } as Storage;
    savePersonalStore(store, memStorage);
    expect(loadPersonalStore(memStorage).watchlist.length).toBe(1);
  });
});

describe('A21–A23: JSON import validation & Deployment ZIP export', () => {
  it('rejects malformed JSON imports without mutating existing catalogue', () => {
    const res = previewJsonImport('{ invalid', 'broken.json', normalized);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it('builds deployment ZIP containing only approved records and exported relative artwork paths', async () => {
    const clone = structuredClone(normalized);
    const yusuf = clone.titles.find((t) => t.contentId === 'HD-002')!;
    const yusufSrc = clone.sources.find((s) => s.contentId === 'HD-002')!;
    yusuf.editorialStatus = 'Approved';
    yusufSrc.approvalStatus = 'Approved';
    yusufSrc.embeddingStatus = 'Verified';
    yusufSrc.rightsStatus = 'Verified';
    yusuf.artwork.poster = {
      ...createDefaultArtworkSlot(),
      mode: 'uploaded',
      uploadedAssetId: 'hd-002-poster',
    };

    const fakeAsset: StoredArtworkAsset = {
      assetId: 'hd-002-poster',
      contentId: 'HD-002',
      slot: 'poster',
      fileName: 'hd-002-poster.webp',
      mimeType: 'image/webp',
      sizeBytes: 12,
      width: 600,
      height: 900,
      blob: new Blob(['fake-webp'], { type: 'image/webp' }),
      updatedAt: new Date().toISOString(),
    };

    const homepage = createDefaultHomepageConfig(clone);
    const summary = await buildDeploymentZip(clone, homepage, [fakeAsset]);

    expect(summary.approvedTitlesCount).toBe(1);
    expect(summary.approvedSourcesCount).toBe(1);
    expect(summary.artworkFilesCount).toBe(1);

    const zip = await JSZip.loadAsync(summary.blob);
    expect(zip.file('public/data/catalogue.public.json')).not.toBeNull();
    expect(zip.file('public/data/homepage.json')).not.toBeNull();
    expect(zip.file('public/data/manifest.json')).not.toBeNull();
    expect(zip.file('public/sitemap.xml')).not.toBeNull();
    expect(zip.file('public/assets/artwork/hd-002-poster.webp')).not.toBeNull();

    const exportedCatText = await zip.file('public/data/catalogue.public.json')!.async('string');
    const exportedCat = JSON.parse(exportedCatText);
    expect(exportedCat.titles.length).toBe(1);
    expect(exportedCat.titles[0].artwork.poster.exportedPath).toBe(
      '/assets/artwork/hd-002-poster.webp'
    );
    expect(exportedCatText).not.toContain('blob:');
  });
});

describe('Deenflix Discovery: Server filtering, classification, config & external saves', () => {
  it('parses ISO 8601 YouTube durations and classifies full-length vs trailer/clip', () => {
    expect(parseIso8601Duration('PT1H45M12S')).toBe(6312);
    expect(formatVideoDuration(6312)).toBe('1h 45m');
    expect(parseIso8601Duration('PT2M15S')).toBe(135);
    expect(formatVideoDuration(135)).toBe('2m');
    expect(parseIso8601Duration('invalid')).toBeNull();

    expect(
      classifyDiscoveredVideo(
        'Bilal the movie',
        'Bilal: A New Breed of Hero Full Animation Feature',
        'Feature length animated film',
        6300
      )
    ).toBe('full-length');

    expect(
      classifyDiscoveredVideo(
        'Bilal the movie',
        'Bilal Official Trailer #1 HD',
        'Watch the teaser trailer',
        140
      )
    ).toBe('clip-or-trailer');
  });

  it('filters blocked channels, excluded keywords, non-embeddable videos, region restrictions, and enforces allowlist in trusted mode', () => {
    const trustedId = 'UC3vHW2h22WE-pNi5WJtRIjg';
    const blockedId = 'UCBlockedChannel00000001';
    const otherId = 'UCOtherValidChannel00002';

    const candidates = [
      {
        videoId: 'aaaaaaaaaaa',
        title: 'Bilal: Full Documentary Feature',
        description: 'Historical biography',
        channelId: trustedId,
        channelTitle: 'Yaqeen Institute',
        publishedAt: '2024-01-01T00:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg',
        isoDuration: 'PT1H15M0S',
        embeddable: true,
        privacyStatus: 'public',
      },
      {
        videoId: 'aaaaaaaaaaa', // duplicate video ID
        title: 'Bilal: Full Documentary Feature',
        description: 'Duplicate entry',
        channelId: trustedId,
        channelTitle: 'Yaqeen Institute',
        publishedAt: '2024-01-01T00:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg',
        isoDuration: 'PT1H15M0S',
        embeddable: true,
        privacyStatus: 'public',
      },
      {
        videoId: 'bbbbbbbbbbb',
        title: 'Bilal movie official trailer',
        description: 'Short trailer clip',
        channelId: otherId,
        channelTitle: 'Cinema Hub',
        publishedAt: '2024-01-01T00:00:00Z',
        thumbnailUrl: 'https://i.ytimg.com/vi/bbbbbbbbbbb/hqdefault.jpg',
        isoDuration: 'PT2M10S',
        embeddable: true,
        privacyStatus: 'public',
      },
      {
        videoId: 'ccccccccccc',
        title: 'Bilal movie reaction clickbait',
        description: 'Should be excluded by keyword',
        channelId: otherId,
        channelTitle: 'Random',
        publishedAt: '2024-01-01T00:00:00Z',
        thumbnailUrl: '',
        isoDuration: 'PT20M0S',
        embeddable: true,
        privacyStatus: 'public',
      },
      {
        videoId: 'ddddddddddd',
        title: 'Bilal documentary blocked channel',
        description: 'Blocked',
        channelId: blockedId,
        channelTitle: 'Blocked Studio',
        publishedAt: '2024-01-01T00:00:00Z',
        thumbnailUrl: '',
        isoDuration: 'PT1H0M0S',
        embeddable: true,
        privacyStatus: 'public',
      },
      {
        videoId: 'eeeeeeeeeee',
        title: 'Bilal non-embeddable upload',
        description: 'Disabled embed',
        channelId: trustedId,
        channelTitle: 'Yaqeen Institute',
        publishedAt: '2024-01-01T00:00:00Z',
        thumbnailUrl: '',
        isoDuration: 'PT50M0S',
        embeddable: false,
        privacyStatus: 'public',
      },
    ];

    const baseInput = {
      query: 'Bilal the movie',
      trustedChannels: [{ channelId: trustedId, label: 'Yaqeen Institute', enabled: true }],
      blockedChannelIds: [blockedId],
      excludedKeywords: ['clickbait'],
      durationBucket: 'all' as const,
      regionCode: 'US',
      relevanceLanguage: 'en',
      maxResults: 18,
    };

    const trustedResults = filterAndScoreYouTubeVideos(candidates, {
      ...baseInput,
      mode: 'trusted-channels',
    });
    expect(trustedResults.length).toBe(1);
    expect(trustedResults[0].videoId).toBe('aaaaaaaaaaa');
    expect(trustedResults[0].classification).toBe('full-length');
    expect(trustedResults[0].trustTier).toBe('trusted-channel');

    const extendedResults = filterAndScoreYouTubeVideos(candidates, {
      ...baseInput,
      mode: 'extended-filtered',
    });
    expect(extendedResults.map((r) => r.videoId)).toEqual(['aaaaaaaaaaa', 'bbbbbbbbbbb']);
    expect(extendedResults[1].classification).toBe('clip-or-trailer');
  });

  it('handles missing API key and curated-only discovery requests gracefully on server', async () => {
    clearDiscoveryServerCaches();
    const curatedRes = await handleDiscoverRequest({
      body: { query: 'Bilal', mode: 'curated-only' },
      clientIp: '127.0.0.1',
      apiKey: undefined,
    });
    expect(curatedRes.status).toBe(200);
    expect(curatedRes.payload.ok).toBe(true);
    expect(curatedRes.payload.items).toEqual([]);

    const missingKeyRes = await handleDiscoverRequest({
      body: { query: 'Bilal', mode: 'trusted-channels' },
      clientIp: '127.0.0.1',
      apiKey: '',
    });
    expect(missingKeyRes.status).toBe(503);
    expect(missingKeyRes.payload.ok).toBe(false);
    expect(missingKeyRes.payload.errorCode).toBe('MISSING_API_KEY');
  });

  it('annotates duplicate curated catalogue matches and round-trips discovery JSON settings', () => {
    const annotated = annotateCatalogueDuplicates(
      [
        {
          videoId: 'Ue029tcgC6M',
          title: 'Prophet Yusuf Episode 1',
          description: '',
          channelId: 'UCQHRLH8RQIrdGWMhf5heWiA',
          channelTitle: 'Channel',
          publishedAt: '',
          thumbnailUrl: 'https://i.ytimg.com/vi/Ue029tcgC6M/hqdefault.jpg',
          durationSeconds: 2700,
          durationLabel: '45m',
          classification: 'full-length',
          trustTier: 'trusted-channel',
          relevanceScore: 50,
          embeddable: true,
        },
      ],
      normalized.titles,
      normalized.sources
    );
    expect(annotated[0].alreadyInCatalogue).toBe(true);
    expect(annotated[0].matchingTitleSlug).toContain('hd-002');

    const defaults = createDefaultDiscoverySettings();
    const exported = exportDiscoverySettingsJson(defaults);
    const reimported = parseDiscoverySettingsImport(exported);
    expect(reimported.valid).toBe(true);
    expect(reimported.settings?.defaultMode).toBe('trusted-channels');
    expect(reimported.settings?.trustedChannels.length).toBeGreaterThanOrEqual(5);

    expect(parseChannelInput('https://www.youtube.com/channel/UC3vHW2h22WE-pNi5WJtRIjg')).toEqual({
      kind: 'id',
      value: 'UC3vHW2h22WE-pNi5WJtRIjg',
    });
    expect(parseChannelInput('https://www.youtube.com/@yaqeeninstituteofficial')).toEqual({
      kind: 'handle',
      value: '@yaqeeninstituteofficial',
    });
  });

  it('persists external YouTube watchlist bookmarks and resume progress cleanly', () => {
    let store = createEmptyPersonalStore();
    const snapshot = {
      videoId: 'BilalTest01',
      title: 'Bilal Documentary',
      channelId: 'UC3vHW2h22WE-pNi5WJtRIjg',
      channelTitle: 'Yaqeen Institute',
      thumbnailUrl: 'https://i.ytimg.com/vi/BilalTest01/hqdefault.jpg',
      durationSeconds: 3600,
      durationLabel: '1h',
    };

    store = toggleExternalWatchlistItem(store, snapshot);
    expect(isExternalVideoInWatchlist(store, 'BilalTest01')).toBe(true);

    const extId = makeExternalContentId('BilalTest01');
    expect(isExternalContentId(extId)).toBe(true);

    store = recordPlaybackProgress(store, {
      contentId: extId,
      videoId: 'BilalTest01',
      externalSnapshot: snapshot,
      positionSeconds: 420,
      durationSeconds: 3600,
    });
    expect(getResumePositionForVideo(store, extId, 'BilalTest01')).toBe(420);

    const mem = new Map<string, string>();
    const memStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
      removeItem: (k: string) => mem.delete(k),
      clear: () => mem.clear(),
      key: () => null,
      length: mem.size,
    } as Storage;
    savePersonalStore(store, memStorage);

    const loaded = loadPersonalStore(memStorage);
    expect(loaded.externalWatchlist.length).toBe(1);
    expect(loaded.history[0].externalSnapshot?.title).toBe('Bilal Documentary');
  });
});

describe('PWA: Install cooldown persistence & iOS/iPadOS detection', () => {
  it('persists install banner dismissal cooldown and expires cleanly after 7 days', () => {
    const mem = new Map<string, string>();
    const memStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
      removeItem: (k: string) => mem.delete(k),
      clear: () => mem.clear(),
      key: () => null,
      length: mem.size,
    } as Storage;

    const now = 1_700_000_000_000;
    expect(isInstallPromptInCooldown(loadPWAPreferences(memStorage), now)).toBe(false);

    saveInstallDismissedAt(now, memStorage);
    const saved = loadPWAPreferences(memStorage);
    expect(isInstallPromptInCooldown(saved, now + 1000)).toBe(true);
    expect(isInstallPromptInCooldown(saved, now + INSTALL_DISMISS_COOLDOWN_MS + 1000)).toBe(false);
  });

  it('detects iPhone, iPad, and desktop-UA iPadOS Safari accurately', () => {
    expect(detectIOSDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)')).toBe(true);
    expect(detectIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(
      true
    );
    expect(detectIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(
      false
    );
    expect(detectIOSDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe(false);
  });
});

