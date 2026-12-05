import type {
  AdvisoryValue,
  ArtworkSlotConfig,
  CollectionDisplayConfig,
  DuplicateWarning,
  EditorialStatus,
  EpisodeRecord,
  HomepageConfig,
  NormalizedCatalogue,
  RamadanDailySlot,
  RawCatalogueExport,
  RawSourceRecord,
  RawTaxonomyItem,
  RawTitleRecord,
  ReferenceType,
  RightsStatus,
  SourceRecord,
  TaxonomyEntry,
  TitleRecord,
  VerificationStatus,
} from '../types/catalogue';
import { isValidYouTubeVideoId, parseYouTubeUrl } from './youtube';

export const SCHEMA_VERSION = 2;

export const DEFAULT_COLLECTION_ORDER = [
  'COL-01', // Ramadan Essentials
  'COL-02', // Historical Epics
  'COL-03', // The Seerah Universe
  'COL-04', // Ramadan TV Classics
  'COL-05', // Cinematic Quran
  'COL-06', // Faith Meets Reason
  'COL-07', // Islamic Anime Universe
  'COL-08', // Legends of Islam
  'COL-09', // After Taraweeh — Movie Night
  'COL-10', // Rise of Islamic Empires
  'COL-11', // The Deedat Archives
  'COL-12', // Discover the Ummah
  'COL-13', // Finding Your Way Back
  'COL-14', // Beyond the Dunya
  'COL-15', // Conversations Worth Your Time
  'COL-16', // Stories That Change You
  'COL-17', // The Golden Age
  'COL-18', // Escape the Dunya
  'COL-19', // Before Iftar — Short Watches
  'COL-20', // Hidden Gems
];

const PORTRAIT_COLLECTIONS = new Set<string>([]);

export function createDefaultArtworkSlot(): ArtworkSlotConfig {
  return {
    mode: 'default',
    focalX: 50,
    focalY: 50,
    zoom: 1,
  };
}

export function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function buildTitleRouteSlug(title: string, contentId: string): string {
  const base = slugifyText(title);
  const idPart = contentId.trim().toLowerCase();
  return base ? `${base}--${idPart}` : idPart;
}

export function extractContentIdFromRouteParam(param: string | undefined): string {
  if (!param) return '';
  const decoded = decodeURIComponent(param).trim();
  if (decoded.includes('--')) {
    const parts = decoded.split('--');
    return parts[parts.length - 1].toUpperCase();
  }
  return decoded.toUpperCase();
}

function normalizeEditorialStatus(val: string | undefined): EditorialStatus {
  const s = (val ?? '').trim().toLowerCase();
  if (s === 'approved') return 'Approved';
  if (s === 'on hold') return 'On hold';
  if (s === 'archived') return 'Archived';
  return 'Review required';
}

function normalizeReferenceType(val: string | undefined, url: string): ReferenceType {
  const s = (val ?? '').trim().toLowerCase();
  if (s === 'direct video') return 'Direct video';
  if (s === 'playlist') return 'Playlist';
  if (s === 'channel') return 'Channel';
  if (s === 'search') return 'Search';
  if (s === 'missing' || !url.trim()) return 'Missing';
  const parsed = parseYouTubeUrl(url);
  return parsed.valid ? parsed.referenceType : 'Missing';
}

function normalizeVerificationStatus(val: string | undefined): VerificationStatus {
  const s = (val ?? '').trim().toLowerCase();
  if (s === 'verified' || s === 'allowed' || s === 'embeddable') return 'Verified';
  if (s === 'failed' || s === 'blocked') return 'Failed';
  if (s === 'restricted') return 'Restricted';
  return 'Not tested';
}

function normalizeRightsStatus(val: string | undefined): RightsStatus {
  const s = (val ?? '').trim().toLowerCase();
  if (s === 'verified' || s === 'cleared' || s === 'authorized') return 'Verified';
  if (s === 'restricted') return 'Restricted';
  if (s === 'rejected') return 'Rejected';
  return 'Not verified';
}

function normalizeAdvisory(val: string | undefined): AdvisoryValue {
  const s = (val ?? '').trim();
  const lower = s.toLowerCase();
  if (!s || lower === 'unknown') return 'Unknown';
  if (lower === 'unverified' || lower === 'pending') return 'Unverified';
  if (lower === 'none') return 'None';
  if (lower === 'present') return 'Present';
  if (lower === 'not applicable') return 'Not applicable';
  if (lower === 'reviewed — permissible') return 'Reviewed — Permissible';
  if (lower === 'reviewed — caution') return 'Reviewed — Caution';
  return 'Unknown';
}

/**
 * Splits recorded language fields faithfully without inventing missing subtitles.
 */
export function parseRecordedLanguages(recorded: string): {
  audioLanguages: string[];
  subtitleLanguages: string[];
} {
  const raw = (recorded ?? '').trim();
  if (!raw || raw.toLowerCase() === 'unknown') {
    return { audioLanguages: ['Unknown'], subtitleLanguages: [] };
  }

  const audio: string[] = [];
  const subs: string[] = [];

  const segments = raw
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const seg of segments) {
    if (seg.includes('/')) {
      const subParts = seg.split('/').map((p) => p.trim()).filter(Boolean);
      for (const sp of subParts) {
        if (/\bsubs?\b/i.test(sp)) {
          const cleanSub = sp.replace(/\bsubs?\b/i, '').trim();
          const mapped = cleanSub.toUpperCase() === 'EN' ? 'English' : cleanSub;
          if (mapped && !subs.includes(mapped)) subs.push(mapped);
        } else {
          if (!audio.includes(sp)) audio.push(sp);
        }
      }
    } else if (/\bsubs?\b/i.test(seg)) {
      const cleanSub = seg.replace(/\bsubs?\b/i, '').trim();
      const mapped = cleanSub.toUpperCase() === 'EN' ? 'English' : cleanSub;
      if (mapped && !subs.includes(mapped)) subs.push(mapped);
    } else {
      const cleanAudio = seg.replace(/\bdub\b/i, '(Dub)').trim();
      if (cleanAudio && !audio.includes(cleanAudio)) audio.push(cleanAudio);
    }
  }

  return {
    audioLanguages: audio.length > 0 ? audio : ['Unknown'],
    subtitleLanguages: subs,
  };
}

function normalizeSource(raw: RawSourceRecord): SourceRecord {
  const url = (raw['YouTube URL'] ?? '').trim();
  const parsed = parseYouTubeUrl(url);
  const refType = normalizeReferenceType(raw['Reference type'], url);
  const rawId = (raw['Video / playlist ID'] ?? '').trim();
  const videoId =
    refType === 'Direct video'
      ? isValidYouTubeVideoId(rawId)
        ? rawId
        : parsed.videoId
      : '';
  const playlistId =
    refType === 'Playlist'
      ? rawId || parsed.playlistId
      : parsed.playlistId;

  const { audioLanguages, subtitleLanguages } = parseRecordedLanguages(
    raw['Language (recorded)'] || raw['Source detail'] || ''
  );

  return {
    sourceId: (raw['Source ID'] ?? '').trim(),
    contentId: (raw['Content ID'] ?? '').trim(),
    originalCategory: (raw['Original category'] ?? '').trim(),
    creatorTitle: (raw['Source title'] ?? '').trim(),
    sourceDetail: (raw['Source detail'] ?? '').trim(),
    languageRecorded: (raw['Language (recorded)'] ?? '').trim() || 'Unknown',
    audioLanguage: audioLanguages[0] ?? 'Unknown',
    subtitleLanguages,
    youtubeUrl: url,
    referenceType: refType,
    videoId,
    playlistId,
    linkOrigin: (raw['Link origin'] ?? '').trim(),
    fileLine: String(raw['File line'] ?? '').trim(),
    earlierDuplicateLine: String(raw['Earlier duplicate line'] ?? '').trim(),
    originalNotes: (raw['Original status / notes'] ?? '').trim(),
    approvalStatus: normalizeEditorialStatus(
      raw['Original status / notes'] === 'On hold' ? 'On hold' : 'Review required'
    ),
    embeddingStatus: normalizeVerificationStatus(raw['Embedding']),
    rightsStatus: normalizeRightsStatus(raw['Rights']),
    availabilityStatus: refType === 'Direct video' && videoId ? 'Unknown' : 'Unavailable',
    durationMinutes: null,
    providerName: '',
    variantLabel: raw['Source detail']?.trim() || audioLanguages[0] || 'Default',
  };
}

function normalizeTaxonomyItem(raw: RawTaxonomyItem): TaxonomyEntry {
  const rawType = raw['Type'];
  const type: TaxonomyEntry['type'] =
    rawType === 'Browse category' || rawType === 'Genre' || rawType === 'Collection'
      ? rawType
      : 'Collection';
  const label = (raw['Label'] ?? '').trim();
  return {
    id: (raw['ID'] ?? '').trim(),
    type,
    label,
    displayOrder: Number.parseInt(String(raw['Display order'] ?? '999'), 10) || 999,
    slug: slugifyText(label) || (raw['ID'] ?? '').toLowerCase(),
  };
}

function normalizeTitle(
  raw: RawTitleRecord,
  genreMappingsByContent: Map<string, { ids: string[]; labels: string[] }>,
  collectionMappingsByContent: Map<string, { ids: string[]; labels: string[] }>,
  sourcesByContent: Map<string, SourceRecord[]>,
  schemaVersion: number
): TitleRecord {
  const contentId = (raw['Content ID'] ?? '').trim();
  const displayTitle = (raw['Title'] ?? '').trim();
  const format = (raw['Format (proposed)'] ?? '').trim();
  const browseCategory = (raw['Browse category'] ?? '').trim();
  const isSeries =
    browseCategory === 'Series' ||
    browseCategory === 'TV Shows' ||
    /series|episodes|anthology|show/i.test(format);

  const mappedGenres = genreMappingsByContent.get(contentId);
  const mappedCollections = collectionMappingsByContent.get(contentId);
  const fallbackGenres = (raw['Genres (proposed)'] ?? '')
    .split(';')
    .map((g) => g.trim())
    .filter(Boolean);
  const fallbackCollections = (raw['Collections (proposed)'] ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter(Boolean);

  const linkedSources = sourcesByContent.get(contentId) ?? [];
  const sourceIdsFromRaw = (raw['Source IDs'] ?? '')
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const allSourceIds = Array.from(
    new Set([...linkedSources.map((s) => s.sourceId), ...sourceIdsFromRaw])
  );

  const { audioLanguages, subtitleLanguages } = parseRecordedLanguages(
    raw['Language (recorded)'] ?? ''
  );

  const bestUrl = (raw['Best source reference'] ?? '').trim();
  const refType = normalizeReferenceType(raw['Reference type'], bestUrl);

  return {
    contentId,
    displayTitle,
    originalTitle: displayTitle,
    slug: buildTitleRouteSlug(displayTitle, contentId),
    browseCategory,
    format,
    productionStyle: (raw['Production style (proposed)'] ?? '').trim(),
    isSeries,
    genreIds: mappedGenres?.ids ?? [],
    genres: mappedGenres?.labels.length ? mappedGenres.labels : fallbackGenres,
    collectionIds: mappedCollections?.ids ?? [],
    collections: mappedCollections?.labels.length
      ? mappedCollections.labels
      : fallbackCollections,
    sourcingCategories: (raw['Sourcing categories'] ?? '').trim(),
    languageRecorded: (raw['Language (recorded)'] ?? '').trim() || 'Unknown',
    audioLanguages,
    subtitleLanguages,
    sourceDetail: (raw['Source detail (as supplied)'] ?? '').trim(),
    bestSourceReference: bestUrl,
    referenceType: refType,
    sourceIds: allSourceIds,
    providerName: '',
    synopsis: '',
    aliases: [],
    durationMinutes: null,
    editorialStatus: normalizeEditorialStatus(raw['Editorial status']),
    embeddingStatus: normalizeVerificationStatus(raw['Embedding']),
    rightsStatus: normalizeRightsStatus(raw['Rights']),
    episodeInventoryStatus: (raw['Episode inventory'] ?? 'Pending').trim(),
    artworkStatus: (raw['Artwork'] ?? 'Pending').trim(),
    subtitlesStatus: (raw['Subtitles'] ?? 'Pending').trim(),
    advisories: {
      music: normalizeAdvisory(raw['Music']),
      prophetDepiction: normalizeAdvisory(raw['Prophet depiction']),
      sahabahDepiction: normalizeAdvisory(raw['Sahabah depiction']),
      contentMaturity: 'Unverified',
    },
    artwork: {
      thumbnail: createDefaultArtworkSlot(),
      poster: createDefaultArtworkSlot(),
      backdrop: createDefaultArtworkSlot(),
    },
    seasons: [],
    archived: false,
    provenance: {
      importedFromSchema: schemaVersion,
      originalEditorialStatus: (raw['Editorial status'] ?? '').trim(),
      originalReferenceType: (raw['Reference type'] ?? '').trim(),
    },
  };
}

export function normalizeRawCatalogue(raw: RawCatalogueExport): NormalizedCatalogue {
  const sources = (raw.sources ?? []).map(normalizeSource);
  const taxonomy = (raw.taxonomy ?? [])
    .map(normalizeTaxonomyItem)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const sourcesByContent = new Map<string, SourceRecord[]>();
  for (const s of sources) {
    const arr = sourcesByContent.get(s.contentId) ?? [];
    arr.push(s);
    sourcesByContent.set(s.contentId, arr);
  }

  const genreMappingsByContent = new Map<string, { ids: string[]; labels: string[] }>();
  for (const gm of raw.genreMappings ?? []) {
    const cid = (gm['Content ID'] ?? '').trim();
    const current = genreMappingsByContent.get(cid) ?? { ids: [], labels: [] };
    if (gm['Genre ID'] && !current.ids.includes(gm['Genre ID'])) {
      current.ids.push(gm['Genre ID']);
    }
    if (gm['Genre'] && !current.labels.includes(gm['Genre'])) {
      current.labels.push(gm['Genre']);
    }
    genreMappingsByContent.set(cid, current);
  }

  const collectionMappingsByContent = new Map<string, { ids: string[]; labels: string[] }>();
  for (const cm of raw.collectionMappings ?? []) {
    const cid = (cm['Content ID'] ?? '').trim();
    const current = collectionMappingsByContent.get(cid) ?? { ids: [], labels: [] };
    if (cm['Collection ID'] && !current.ids.includes(cm['Collection ID'])) {
      current.ids.push(cm['Collection ID']);
    }
    if (cm['Collection'] && !current.labels.includes(cm['Collection'])) {
      current.labels.push(cm['Collection']);
    }
    collectionMappingsByContent.set(cid, current);
  }

  const titles = (raw.titles ?? []).map((t) =>
    normalizeTitle(
      t,
      genreMappingsByContent,
      collectionMappingsByContent,
      sourcesByContent,
      raw.schemaVersion ?? 1
    )
  );

  return {
    schemaVersion: SCHEMA_VERSION,
    normalizedAt: new Date().toISOString(),
    publicationNote:
      raw.publicationNote ??
      'Provisional catalogue export. No record is deemed approved or playable solely because it is present.',
    isPublicExport: false,
    counts: {
      titles: titles.length,
      sources: sources.length,
      genreMappings: (raw.genreMappings ?? []).length,
      collectionMappings: (raw.collectionMappings ?? []).length,
      taxonomy: taxonomy.length,
    },
    titles,
    sources,
    taxonomy,
    genreMappings: raw.genreMappings ?? [],
    collectionMappings: raw.collectionMappings ?? [],
  };
}

/**
 * Publication gate for an individual source video.
 * Title approval does NOT auto-approve a source or episode.
 */
export function isSourcePlayableInPublic(
  title: TitleRecord,
  source: SourceRecord
): boolean {
  if (title.archived) return false;
  if (title.editorialStatus !== 'Approved') return false;
  if (source.referenceType !== 'Direct video') return false;
  if (!isValidYouTubeVideoId(source.videoId)) return false;
  if (source.approvalStatus !== 'Approved') return false;
  if (source.embeddingStatus !== 'Verified') return false;
  if (source.rightsStatus !== 'Verified') return false;
  if (source.availabilityStatus === 'Unavailable') return false;
  return true;
}

/**
 * Publication gate for an individual episode.
 * Title approval does NOT auto-approve episodes.
 */
export function isEpisodePlayableInPublic(
  title: TitleRecord,
  episode: EpisodeRecord
): boolean {
  if (title.archived) return false;
  if (title.editorialStatus !== 'Approved') return false;
  if (!isValidYouTubeVideoId(episode.videoId)) return false;
  if (episode.approvalStatus !== 'Approved') return false;
  if (episode.embeddingStatus !== 'Verified') return false;
  if (episode.rightsStatus !== 'Verified') return false;
  if (episode.availabilityStatus === 'Unavailable') return false;
  return true;
}

/**
 * Returns all playable videos for a title in public mode (sources + episodes).
 */
export function getPublicPlayableSourcesForTitle(
  title: TitleRecord,
  allSources: SourceRecord[]
): SourceRecord[] {
  return allSources.filter(
    (s) => s.contentId === title.contentId && isSourcePlayableInPublic(title, s)
  );
}

export function getPublicPlayableEpisodesForTitle(title: TitleRecord): EpisodeRecord[] {
  const episodes: EpisodeRecord[] = [];
  for (const season of title.seasons) {
    for (const ep of season.episodes) {
      if (isEpisodePlayableInPublic(title, ep)) {
        episodes.push(ep);
      }
    }
  }
  return episodes;
}

/**
 * A title is eligible for public display only when explicitly Approved, not archived,
 * and has at least one approved, verified playable direct video (source or episode).
 */
export function isTitlePubliclyEligible(
  title: TitleRecord,
  allSources: SourceRecord[]
): boolean {
  if (title.archived || title.editorialStatus !== 'Approved') return false;
  const playableSources = getPublicPlayableSourcesForTitle(title, allSources);
  const playableEpisodes = getPublicPlayableEpisodesForTitle(title);
  return playableSources.length > 0 || playableEpisodes.length > 0;
}

/**
 * Runtime playback eligibility helper:
 * - When requireStrictApproval is true (public production bundle), enforces full editorial approval gate.
 * - When requireStrictApproval is false (Netflix-style live Studio app), allows any non-archived,
 *   non-on-hold title with a real direct YouTube video ID to play immediately.
 */
export function isSourcePlayableInApp(
  title: TitleRecord,
  source: SourceRecord,
  requireStrictApproval: boolean
): boolean {
  if (requireStrictApproval) {
    return isSourcePlayableInPublic(title, source);
  }
  if (title.archived || title.editorialStatus === 'On hold') return false;
  if (source.referenceType !== 'Direct video') return false;
  if (!isValidYouTubeVideoId(source.videoId)) return false;
  if (source.availabilityStatus === 'Unavailable') return false;
  return true;
}

export function isEpisodePlayableInApp(
  title: TitleRecord,
  episode: EpisodeRecord,
  requireStrictApproval: boolean
): boolean {
  if (requireStrictApproval) {
    return isEpisodePlayableInPublic(title, episode);
  }
  if (title.archived || title.editorialStatus === 'On hold') return false;
  if (!isValidYouTubeVideoId(episode.videoId)) return false;
  if (episode.availabilityStatus === 'Unavailable') return false;
  return true;
}

export function getPlayableSourcesForTitle(
  title: TitleRecord,
  allSources: SourceRecord[],
  requireStrictApproval: boolean
): SourceRecord[] {
  return allSources.filter(
    (s) =>
      s.contentId === title.contentId &&
      isSourcePlayableInApp(title, s, requireStrictApproval)
  );
}

export function getPlayableEpisodesForTitle(
  title: TitleRecord,
  requireStrictApproval: boolean
): EpisodeRecord[] {
  const episodes: EpisodeRecord[] = [];
  for (const season of title.seasons) {
    for (const ep of season.episodes) {
      if (isEpisodePlayableInApp(title, ep, requireStrictApproval)) {
        episodes.push(ep);
      }
    }
  }
  return episodes;
}

export function isTitlePlayableInApp(
  title: TitleRecord,
  allSources: SourceRecord[],
  requireStrictApproval: boolean
): boolean {
  if (title.archived) return false;
  return (
    getPlayableSourcesForTitle(title, allSources, requireStrictApproval).length > 0 ||
    getPlayableEpisodesForTitle(title, requireStrictApproval).length > 0
  );
}

/**
 * Filters a normalized catalogue strictly for public runtime / deployment export.
 * Removes all unapproved, on-hold, archived, and unverified records completely.
 */
export function filterPublicCatalogue(
  catalogue: NormalizedCatalogue
): NormalizedCatalogue {
  const approvedTitles: TitleRecord[] = [];
  const approvedSources: SourceRecord[] = [];

  for (const title of catalogue.titles) {
    if (!isTitlePubliclyEligible(title, catalogue.sources)) continue;

    const validSources = getPublicPlayableSourcesForTitle(title, catalogue.sources);
    const filteredSeasons = title.seasons
      .map((season) => ({
        ...season,
        episodes: season.episodes.filter((ep) => isEpisodePlayableInPublic(title, ep)),
      }))
      .filter((season) => season.episodes.length > 0);

    approvedSources.push(...validSources);
    approvedTitles.push({
      ...title,
      sourceIds: validSources.map((s) => s.sourceId),
      seasons: filteredSeasons,
    });
  }

  const approvedTitleIds = new Set(approvedTitles.map((t) => t.contentId));
  const filteredGenreMappings = catalogue.genreMappings.filter((m) =>
    approvedTitleIds.has(m['Content ID'])
  );
  const filteredCollectionMappings = catalogue.collectionMappings.filter((m) =>
    approvedTitleIds.has(m['Content ID'])
  );

  return {
    schemaVersion: SCHEMA_VERSION,
    normalizedAt: new Date().toISOString(),
    publicationNote:
      'Public Deenflix catalogue export containing only explicitly approved titles and verified playable videos.',
    isPublicExport: true,
    counts: {
      titles: approvedTitles.length,
      sources: approvedSources.length,
      genreMappings: filteredGenreMappings.length,
      collectionMappings: filteredCollectionMappings.length,
      taxonomy: catalogue.taxonomy.length,
    },
    titles: approvedTitles,
    sources: approvedSources,
    taxonomy: catalogue.taxonomy,
    genreMappings: filteredGenreMappings,
    collectionMappings: filteredCollectionMappings,
  };
}

/**
 * Returns the primary known YouTube video ID for thumbnail fallback if one exists
 * (does NOT imply playability or approval).
 */
export function getPrimaryKnownVideoId(
  title: TitleRecord,
  allSources: SourceRecord[]
): string | null {
  const titleSources = allSources.filter((s) => s.contentId === title.contentId);
  for (const s of titleSources) {
    if (s.referenceType === 'Direct video' && isValidYouTubeVideoId(s.videoId)) {
      return s.videoId;
    }
  }
  for (const season of title.seasons) {
    for (const ep of season.episodes) {
      if (isValidYouTubeVideoId(ep.videoId)) {
        return ep.videoId;
      }
    }
  }
  const parsedBest = parseYouTubeUrl(title.bestSourceReference);
  if (parsedBest.valid && parsedBest.referenceType === 'Direct video' && parsedBest.videoId) {
    return parsedBest.videoId;
  }
  return null;
}

/**
 * Creates the default homepage configuration strictly adhering to the 20-collection taxonomy order
 * plus manually configurable Ramadan seasonal collections (30-Day Watchlist, Last Ten Nights, Eid).
 */
export function createDefaultHomepageConfig(catalogue: NormalizedCatalogue): HomepageConfig {
  const collectionEntries = catalogue.taxonomy
    .filter((t) => t.type === 'Collection')
    .sort((a, b) => {
      const idxA = DEFAULT_COLLECTION_ORDER.indexOf(a.id);
      const idxB = DEFAULT_COLLECTION_ORDER.indexOf(b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.displayOrder - b.displayOrder;
    });

  const collections: CollectionDisplayConfig[] = collectionEntries.map((entry) => {
    const memberIds = catalogue.titles
      .filter(
        (t) =>
          !t.archived &&
          (t.collectionIds.includes(entry.id) || t.collections.includes(entry.label))
      )
      .map((t) => t.contentId);

    return {
      collectionId: entry.id,
      label: entry.label,
      enabled: true,
      layout: PORTRAIT_COLLECTIONS.has(entry.id) ? 'portrait' : 'landscape',
      titleIds: memberIds,
    };
  });

  const thirtyDaySlots: RamadanDailySlot[] = Array.from({ length: 30 }, (_, i) => ({
    day: i + 1,
    label: `Day ${i + 1}`,
    contentId: null,
  }));

  return {
    schemaVersion: SCHEMA_VERSION,
    hero: {
      enabled: true,
      featuredContentId: null,
      customHeadline: '',
      customSynopsis: '',
    },
    collections,
    ramadan: {
      enabled: true,
      bannerTitle: 'Ramadan Curated Viewing',
      bannerSubtitle:
        'Manually curated spiritual, historical, and educational selections for calm, purposeful watching.',
      thirtyDayEnabled: true,
      thirtyDaySlots,
      lastTenNightsEnabled: true,
      lastTenNightsTitleIds: [],
      eidEnabled: true,
      eidTitleIds: [],
    },
  };
}

/**
 * Detects duplicate Content IDs, duplicate video IDs across different titles,
 * and accidental same-name titles while allowing legitimate multi-source language variants.
 */
export function detectDuplicates(catalogue: NormalizedCatalogue): DuplicateWarning[] {
  const warnings: DuplicateWarning[] = [];

  // 1. Duplicate Content IDs
  const contentIdCounts = new Map<string, number>();
  for (const t of catalogue.titles) {
    contentIdCounts.set(t.contentId, (contentIdCounts.get(t.contentId) ?? 0) + 1);
  }
  for (const [cid, count] of contentIdCounts) {
    if (count > 1) {
      warnings.push({
        type: 'duplicate-content-id',
        severity: 'error',
        message: `Duplicate Content ID "${cid}" appears ${count} times.`,
        affectedIds: [cid],
      });
    }
  }

  // 2. Same normalized title across different Content IDs
  const titleNameMap = new Map<string, string[]>();
  for (const t of catalogue.titles) {
    if (t.archived) continue;
    const key = t.displayTitle.trim().toLowerCase();
    if (!key) continue;
    const ids = titleNameMap.get(key) ?? [];
    ids.push(t.contentId);
    titleNameMap.set(key, ids);
  }
  for (const [name, ids] of titleNameMap) {
    if (ids.length > 1) {
      warnings.push({
        type: 'same-title',
        severity: 'warning',
        message: `Multiple records share the title "${name}" (${ids.join(', ')}). Verify whether they are distinct works or variants.`,
        affectedIds: ids,
      });
    }
  }

  // 3. Shared video ID across distinct Content IDs (same Content ID multi-variants are legitimate)
  const videoIdToContentIds = new Map<string, Set<string>>();
  for (const s of catalogue.sources) {
    if (!isValidYouTubeVideoId(s.videoId)) continue;
    const set = videoIdToContentIds.get(s.videoId) ?? new Set<string>();
    set.add(s.contentId);
    videoIdToContentIds.set(s.videoId, set);
  }
  for (const [videoId, cidSet] of videoIdToContentIds) {
    if (cidSet.size > 1) {
      const affected = Array.from(cidSet);
      warnings.push({
        type: 'duplicate-video-id',
        severity: 'warning',
        message: `YouTube video ID "${videoId}" is linked to multiple titles (${affected.join(', ')}). Confirm if intentional cross-listing or duplicate.`,
        affectedIds: affected,
      });
    }
  }

  return warnings;
}

/**
 * Computes related titles from shared genres and category with deterministic tie-breaking.
 * Excludes self and respects the provided visible title pool.
 */
export function getRelatedTitles(
  target: TitleRecord,
  visiblePool: TitleRecord[],
  limit = 10
): TitleRecord[] {
  const targetGenres = new Set(target.genres.map((g) => g.toLowerCase()));
  const targetCollections = new Set(target.collections.map((c) => c.toLowerCase()));

  const scored: Array<{ title: TitleRecord; score: number }> = [];

  for (const candidate of visiblePool) {
    if (candidate.contentId === target.contentId) continue;
    if (candidate.archived) continue;

    let score = 0;
    for (const g of candidate.genres) {
      if (targetGenres.has(g.toLowerCase())) score += 3;
    }
    if (candidate.browseCategory === target.browseCategory) {
      score += 2;
    }
    for (const c of candidate.collections) {
      if (targetCollections.has(c.toLowerCase())) score += 1;
    }

    if (score > 0) {
      scored.push({ title: candidate, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.title.contentId.localeCompare(b.title.contentId);
  });

  return scored.slice(0, limit).map((item) => item.title);
}
