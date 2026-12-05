export type EditorialStatus = 'Review required' | 'Approved' | 'On hold' | 'Archived';

export type ReferenceType = 'Direct video' | 'Playlist' | 'Channel' | 'Search' | 'Missing';

export type VerificationStatus = 'Not tested' | 'Verified' | 'Failed' | 'Restricted';

export type RightsStatus = 'Not verified' | 'Verified' | 'Restricted' | 'Rejected';

export type AvailabilityStatus = 'Unknown' | 'Available' | 'Unavailable';

export type AdvisoryValue = 'Unknown' | 'Unverified' | 'None' | 'Present' | 'Not applicable' | 'Reviewed — Permissible' | 'Reviewed — Caution';

export type ArtworkSlotKey = 'thumbnail' | 'poster' | 'backdrop' | 'episode';

export type ArtworkMode = 'default' | 'uploaded' | 'external' | 'fallback';

export type RailLayout = 'landscape' | 'portrait';

export type DurationBucket = 'all' | 'under-15' | '15-30' | '30-60' | '60-plus' | 'unknown';

export type SortOption = 'featured' | 'title-asc' | 'shortest' | 'longest' | 'series-first';

export type AppViewMode = 'public' | 'draft-preview';

/** Raw workbook-exported JSON shapes matching Deenflix_Catalogue.json exactly */
export interface RawTitleRecord {
  'Content ID': string;
  'Title': string;
  'Browse category': string;
  'Format (proposed)': string;
  'Production style (proposed)': string;
  'Genres (proposed)': string;
  'Collections (proposed)': string;
  'Sourcing categories': string;
  'Language (recorded)': string;
  'Source detail (as supplied)': string;
  'Best source reference': string;
  'Reference type': string;
  'Source IDs': string;
  'Editorial status': string;
  'Embedding': string;
  'Rights': string;
  'Episode inventory': string;
  'Artwork': string;
  'Music': string;
  'Prophet depiction': string;
  'Sahabah depiction': string;
  'Subtitles': string;
}

export interface RawSourceRecord {
  'Source ID': string;
  'Content ID': string;
  'Original category': string;
  'Source title': string;
  'Source detail': string;
  'Language (recorded)': string;
  'YouTube URL': string;
  'Reference type': string;
  'Video / playlist ID': string;
  'Link origin': string;
  'File line': string;
  'Earlier duplicate line': string;
  'Original status / notes': string;
  'Embedding': string;
  'Rights': string;
}

export interface RawGenreMapping {
  'Content ID': string;
  'Title': string;
  'Genre ID': string;
  'Genre': string;
}

export interface RawCollectionMapping {
  'Content ID': string;
  'Title': string;
  'Collection ID': string;
  'Collection': string;
}

export interface RawTaxonomyItem {
  'ID': string;
  'Type': 'Browse category' | 'Genre' | 'Collection' | string;
  'Label': string;
  'Display order': string;
}

export interface RawCatalogueExport {
  schemaVersion: number;
  publicationNote?: string;
  counts: {
    titles: number;
    sources: number;
    genreMappings: number;
    collectionMappings: number;
    taxonomy: number;
  };
  titles: RawTitleRecord[];
  sources: RawSourceRecord[];
  genreMappings: RawGenreMapping[];
  collectionMappings: RawCollectionMapping[];
  taxonomy: RawTaxonomyItem[];
}

/** Normalized schema v2 */
export interface ArtworkSlotConfig {
  mode: ArtworkMode;
  uploadedAssetId?: string;
  exportedPath?: string;
  externalUrl?: string;
  focalX: number; // 0 to 100
  focalY: number; // 0 to 100
  zoom: number; // 1 to 2
  attributionNote?: string;
}

export interface TitleArtworkConfig {
  thumbnail: ArtworkSlotConfig;
  poster: ArtworkSlotConfig;
  backdrop: ArtworkSlotConfig;
}

export interface ReligiousAdvisories {
  music: AdvisoryValue;
  prophetDepiction: AdvisoryValue;
  sahabahDepiction: AdvisoryValue;
  contentMaturity: AdvisoryValue;
  notes?: string;
}

export interface SourceRecord {
  sourceId: string;
  contentId: string;
  originalCategory: string;
  creatorTitle: string;
  sourceDetail: string;
  languageRecorded: string;
  audioLanguage: string;
  subtitleLanguages: string[];
  youtubeUrl: string;
  referenceType: ReferenceType;
  videoId: string;
  playlistId: string;
  linkOrigin: string;
  fileLine: string;
  earlierDuplicateLine: string;
  originalNotes: string;
  approvalStatus: EditorialStatus;
  embeddingStatus: VerificationStatus;
  rightsStatus: RightsStatus;
  availabilityStatus: AvailabilityStatus;
  durationMinutes: number | null;
  providerName?: string;
  variantLabel?: string;
}

export interface EpisodeRecord {
  episodeId: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  creatorTitle?: string;
  synopsis?: string;
  youtubeUrl: string;
  videoId: string;
  audioLanguage: string;
  subtitleLanguages: string[];
  durationMinutes: number | null;
  approvalStatus: EditorialStatus;
  embeddingStatus: VerificationStatus;
  rightsStatus: RightsStatus;
  availabilityStatus: AvailabilityStatus;
  artwork: ArtworkSlotConfig;
}

export interface SeasonRecord {
  seasonNumber: number;
  label: string;
  episodes: EpisodeRecord[];
}

export interface TitleRecord {
  contentId: string;
  displayTitle: string;
  originalTitle: string;
  slug: string;
  browseCategory: string;
  format: string;
  productionStyle: string;
  isSeries: boolean;
  genreIds: string[];
  genres: string[];
  collectionIds: string[];
  collections: string[];
  sourcingCategories: string;
  languageRecorded: string;
  audioLanguages: string[];
  subtitleLanguages: string[];
  sourceDetail: string;
  bestSourceReference: string;
  referenceType: ReferenceType;
  sourceIds: string[];
  providerName: string;
  synopsis: string;
  aliases: string[];
  durationMinutes: number | null;
  editorialStatus: EditorialStatus;
  embeddingStatus: VerificationStatus;
  rightsStatus: RightsStatus;
  episodeInventoryStatus: string;
  artworkStatus: string;
  subtitlesStatus: string;
  advisories: ReligiousAdvisories;
  artwork: TitleArtworkConfig;
  seasons: SeasonRecord[];
  archived: boolean;
  provenance: {
    importedFromSchema: number;
    originalEditorialStatus: string;
    originalReferenceType: string;
  };
}

export interface TaxonomyEntry {
  id: string;
  type: 'Browse category' | 'Genre' | 'Collection';
  label: string;
  displayOrder: number;
  slug: string;
}

export interface NormalizedCatalogue {
  schemaVersion: number;
  normalizedAt: string;
  publicationNote: string;
  isPublicExport: boolean;
  counts: {
    titles: number;
    sources: number;
    genreMappings: number;
    collectionMappings: number;
    taxonomy: number;
  };
  titles: TitleRecord[];
  sources: SourceRecord[];
  taxonomy: TaxonomyEntry[];
  genreMappings: RawGenreMapping[];
  collectionMappings: RawCollectionMapping[];
}

export interface CollectionDisplayConfig {
  collectionId: string;
  label: string;
  enabled: boolean;
  layout: RailLayout;
  titleIds: string[];
  description?: string;
}

export interface RamadanDailySlot {
  day: number; // 1 to 30
  label: string;
  contentId: string | null;
}

export interface RamadanConfig {
  enabled: boolean;
  bannerTitle: string;
  bannerSubtitle: string;
  thirtyDayEnabled: boolean;
  thirtyDaySlots: RamadanDailySlot[];
  lastTenNightsEnabled: boolean;
  lastTenNightsTitleIds: string[];
  eidEnabled: boolean;
  eidTitleIds: string[];
}

export interface HomepageConfig {
  schemaVersion: number;
  hero: {
    enabled: boolean;
    featuredContentId: string | null;
    customHeadline: string;
    customSynopsis: string;
  };
  collections: CollectionDisplayConfig[];
  ramadan: RamadanConfig;
}

export interface StoredArtworkAsset {
  assetId: string;
  contentId: string;
  slot: ArtworkSlotKey;
  episodeId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  blob: Blob;
  attributionNote?: string;
  updatedAt: string;
}

export type DiscoveryMode = 'curated-only' | 'trusted-channels' | 'extended-filtered';

export type DiscoveredVideoClassification = 'full-length' | 'clip-or-trailer' | 'standard';

export type DiscoveredVideoTrustTier = 'trusted-channel' | 'filtered-external';

export interface TrustedChannelEntry {
  channelId: string;
  label: string;
  enabled: boolean;
  notes?: string;
}

export interface DiscoverySettings {
  schemaVersion: number;
  defaultMode: DiscoveryMode;
  trustedChannels: TrustedChannelEntry[];
  blockedChannelIds: string[];
  excludedKeywords: string[];
  regionCode: string;
  relevanceLanguage: string;
  maxResults: number;
}

export interface DiscoveredYouTubeVideo {
  videoId: string;
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  durationLabel: string;
  classification: DiscoveredVideoClassification;
  trustTier: DiscoveredVideoTrustTier;
  matchedTrustedChannelLabel?: string;
  relevanceScore: number;
  embeddable: boolean;
  alreadyInCatalogue?: boolean;
  matchingTitleSlug?: string;
  matchingTitleDisplay?: string;
}

export interface ExternalVideoSnapshot {
  videoId: string;
  title: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  durationLabel: string;
  publishedAt?: string;
  classification?: DiscoveredVideoClassification;
  trustTier?: DiscoveredVideoTrustTier;
}

export interface ExternalWatchlistItem extends ExternalVideoSnapshot {
  addedAt: string;
}

export interface WatchlistEntry {
  contentId: string;
  addedAt: string;
}

export interface WatchProgressEntry {
  key: string; // `${contentId}::${videoId}`
  contentId: string;
  videoId: string;
  sourceId?: string;
  episodeId?: string;
  episodeLabel?: string;
  languageLabel?: string;
  externalSnapshot?: ExternalVideoSnapshot;
  positionSeconds: number;
  durationSeconds: number;
  percentComplete: number;
  completed: boolean;
  updatedAt: string;
}

export interface PersonalStoreState {
  schemaVersion: number;
  watchlist: WatchlistEntry[];
  externalWatchlist: ExternalWatchlistItem[];
  history: WatchProgressEntry[];
  dismissedRamadanBanner: boolean;
}

export interface DuplicateWarning {
  type: 'duplicate-content-id' | 'duplicate-video-id' | 'same-title';
  severity: 'error' | 'warning';
  message: string;
  affectedIds: string[];
}
