import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type {
  DuplicateWarning,
  EpisodeRecord,
  HomepageConfig,
  NormalizedCatalogue,
  RawCatalogueExport,
  RawCollectionMapping,
  RawGenreMapping,
  RawSourceRecord,
  RawTaxonomyItem,
  RawTitleRecord,
  StoredArtworkAsset,
  TitleRecord,
} from '../types/catalogue';
import {
  buildExportedArtworkRelativePath,
  clearAllArtworkAssets,
  getAllArtworkAssets,
  saveArtworkAsset,
} from './artworkDb';
import {
  createDefaultArtworkSlot,
  detectDuplicates,
  filterPublicCatalogue,
  normalizeRawCatalogue,
  SCHEMA_VERSION,
} from './catalogueAdapter';
import { parseYouTubeUrl } from './youtube';

export interface ImportPreviewResult {
  valid: boolean;
  sourceFormat: 'json' | 'xlsx';
  fileName: string;
  errors: string[];
  warnings: DuplicateWarning[];
  counts: {
    titles: number;
    sources: number;
    genreMappings: number;
    collectionMappings: number;
    taxonomy: number;
    preservedApprovals: number;
  };
  mergedCatalogue?: NormalizedCatalogue;
}

const REQUIRED_TITLE_HEADERS = ['Content ID', 'Title', 'Browse category'];

function mergePreservingEditorialWork(
  incoming: NormalizedCatalogue,
  existing: NormalizedCatalogue
): { merged: NormalizedCatalogue; preservedApprovals: number } {
  const existingTitlesById = new Map(existing.titles.map((t) => [t.contentId, t]));
  const existingSourcesById = new Map(existing.sources.map((s) => [s.sourceId, s]));
  let preservedApprovals = 0;

  const mergedTitles: TitleRecord[] = incoming.titles.map((t) => {
    const prev = existingTitlesById.get(t.contentId);
    if (!prev) return t;

    const hadEditorialWork =
      prev.editorialStatus === 'Approved' ||
      prev.archived ||
      prev.synopsis.length > 0 ||
      prev.seasons.length > 0 ||
      prev.artwork.thumbnail.mode !== 'default' ||
      prev.artwork.poster.mode !== 'default' ||
      prev.artwork.backdrop.mode !== 'default';

    if (prev.editorialStatus === 'Approved') {
      preservedApprovals += 1;
    }

    if (!hadEditorialWork) return t;

    return {
      ...t,
      displayTitle: prev.displayTitle || t.displayTitle,
      providerName: prev.providerName || t.providerName,
      synopsis: prev.synopsis || t.synopsis,
      aliases: prev.aliases.length > 0 ? prev.aliases : t.aliases,
      durationMinutes: prev.durationMinutes ?? t.durationMinutes,
      editorialStatus: prev.editorialStatus,
      embeddingStatus: prev.embeddingStatus,
      rightsStatus: prev.rightsStatus,
      advisories: prev.advisories,
      artwork: prev.artwork,
      seasons: prev.seasons,
      archived: prev.archived,
    };
  });

  // Preserve editor-created titles not present in the imported sheet
  const incomingTitleIds = new Set(incoming.titles.map((t) => t.contentId));
  for (const prev of existing.titles) {
    if (!incomingTitleIds.has(prev.contentId)) {
      mergedTitles.push(prev);
    }
  }

  const mergedSources = incoming.sources.map((s) => {
    const prev = existingSourcesById.get(s.sourceId);
    if (!prev) return s;
    return {
      ...s,
      approvalStatus: prev.approvalStatus,
      embeddingStatus: prev.embeddingStatus,
      rightsStatus: prev.rightsStatus,
      availabilityStatus: prev.availabilityStatus,
      durationMinutes: prev.durationMinutes ?? s.durationMinutes,
      providerName: prev.providerName || s.providerName,
      variantLabel: prev.variantLabel || s.variantLabel,
    };
  });

  const incomingSourceIds = new Set(incoming.sources.map((s) => s.sourceId));
  for (const prev of existing.sources) {
    if (!incomingSourceIds.has(prev.sourceId)) {
      mergedSources.push(prev);
    }
  }

  return {
    merged: {
      ...incoming,
      titles: mergedTitles,
      sources: mergedSources,
      counts: {
        ...incoming.counts,
        titles: mergedTitles.length,
        sources: mergedSources.length,
      },
    },
    preservedApprovals,
  };
}

/**
 * Parses and validates a supplied JSON file (either raw workbook JSON or normalized v2 JSON)
 * without mutating current catalogue state.
 */
export function previewJsonImport(
  rawText: string,
  fileName: string,
  existing: NormalizedCatalogue
): ImportPreviewResult {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      valid: false,
      sourceFormat: 'json',
      fileName,
      errors: [
        `Malformed JSON file: ${err instanceof Error ? err.message : 'Unable to parse JSON.'}`,
      ],
      warnings: [],
      counts: {
        titles: 0,
        sources: 0,
        genreMappings: 0,
        collectionMappings: 0,
        taxonomy: 0,
        preservedApprovals: 0,
      },
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      valid: false,
      sourceFormat: 'json',
      fileName,
      errors: ['JSON root must be an object containing catalogue records.'],
      warnings: [],
      counts: {
        titles: 0,
        sources: 0,
        genreMappings: 0,
        collectionMappings: 0,
        taxonomy: 0,
        preservedApprovals: 0,
      },
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.titles) || obj.titles.length === 0) {
    return {
      valid: false,
      sourceFormat: 'json',
      fileName,
      errors: ['JSON file does not contain a non-empty "titles" array.'],
      warnings: [],
      counts: {
        titles: 0,
        sources: 0,
        genreMappings: 0,
        collectionMappings: 0,
        taxonomy: 0,
        preservedApprovals: 0,
      },
    };
  }

  const firstTitle = obj.titles[0] as Record<string, unknown>;
  let normalizedIncoming: NormalizedCatalogue;

  // Detect raw workbook JSON vs normalized v2 JSON
  if ('Content ID' in firstTitle) {
    for (const reqKey of REQUIRED_TITLE_HEADERS) {
      if (!(reqKey in firstTitle)) {
        errors.push(`Missing required title column "${reqKey}".`);
      }
    }
    if (errors.length > 0) {
      return {
        valid: false,
        sourceFormat: 'json',
        fileName,
        errors,
        warnings: [],
        counts: {
          titles: 0,
          sources: 0,
          genreMappings: 0,
          collectionMappings: 0,
          taxonomy: 0,
          preservedApprovals: 0,
        },
      };
    }
    normalizedIncoming = normalizeRawCatalogue(obj as unknown as RawCatalogueExport);
  } else if ('contentId' in firstTitle) {
    const incoming = obj as unknown as NormalizedCatalogue;
    normalizedIncoming = {
      ...incoming,
      schemaVersion: SCHEMA_VERSION,
      taxonomy: incoming.taxonomy?.length ? incoming.taxonomy : existing.taxonomy,
      sources: Array.isArray(incoming.sources) ? incoming.sources : [],
      genreMappings: Array.isArray(incoming.genreMappings) ? incoming.genreMappings : [],
      collectionMappings: Array.isArray(incoming.collectionMappings)
        ? incoming.collectionMappings
        : [],
    };
  } else {
    return {
      valid: false,
      sourceFormat: 'json',
      fileName,
      errors: [
        'Unrecognized title record schema. Expected "Content ID" (raw export) or "contentId" (normalized v2).',
      ],
      warnings: [],
      counts: {
        titles: 0,
        sources: 0,
        genreMappings: 0,
        collectionMappings: 0,
        taxonomy: 0,
        preservedApprovals: 0,
      },
    };
  }

  // Row-level validation
  normalizedIncoming.titles.forEach((t, idx) => {
    if (!t.contentId) {
      errors.push(`Title row ${idx + 1} is missing a Content ID.`);
    }
    if (!t.displayTitle) {
      errors.push(`Title "${t.contentId || idx + 1}" is missing a Title.`);
    }
  });

  normalizedIncoming.sources.forEach((s, idx) => {
    if (s.youtubeUrl) {
      const check = parseYouTubeUrl(s.youtubeUrl);
      if (!check.valid) {
        errors.push(
          `Source "${s.sourceId || idx + 1}" has invalid YouTube URL: ${check.error}`
        );
      }
    }
  });

  const { merged, preservedApprovals } = mergePreservingEditorialWork(
    normalizedIncoming,
    existing
  );
  const warnings = detectDuplicates(merged);

  return {
    valid: errors.length === 0,
    sourceFormat: 'json',
    fileName,
    errors,
    warnings,
    counts: {
      titles: normalizedIncoming.titles.length,
      sources: normalizedIncoming.sources.length,
      genreMappings: normalizedIncoming.genreMappings.length,
      collectionMappings: normalizedIncoming.collectionMappings.length,
      taxonomy: normalizedIncoming.taxonomy.length,
      preservedApprovals,
    },
    mergedCatalogue: errors.length === 0 ? merged : undefined,
  };
}

/**
 * Parses and validates an uploaded Excel workbook (.xlsx/.xls) using SheetJS CE.
 */
export function previewExcelImport(
  buffer: ArrayBuffer,
  fileName: string,
  existing: NormalizedCatalogue
): ImportPreviewResult {
  const errors: string[] = [];
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: 'array' });
  } catch (err) {
    return {
      valid: false,
      sourceFormat: 'xlsx',
      fileName,
      errors: [
        `Could not read Excel workbook: ${err instanceof Error ? err.message : 'Invalid file'}`,
      ],
      warnings: [],
      counts: {
        titles: 0,
        sources: 0,
        genreMappings: 0,
        collectionMappings: 0,
        taxonomy: 0,
        preservedApprovals: 0,
      },
    };
  }

  const findSheet = (patterns: RegExp[]): XLSX.WorkSheet | null => {
    for (const name of wb.SheetNames) {
      if (patterns.some((p) => p.test(name))) {
        return wb.Sheets[name];
      }
    }
    return null;
  };

  const titleSheet =
    findSheet([/titles?/i, /catalogue/i, /content/i]) ?? wb.Sheets[wb.SheetNames[0]];
  const sourceSheet = findSheet([/sources?/i, /links?/i]);
  const genreSheet = findSheet([/genre/i]);
  const collectionSheet = findSheet([/collection/i]);
  const taxonomySheet = findSheet([/taxonomy/i]);

  if (!titleSheet) {
    return {
      valid: false,
      sourceFormat: 'xlsx',
      fileName,
      errors: ['Workbook contains no readable worksheets.'],
      warnings: [],
      counts: {
        titles: 0,
        sources: 0,
        genreMappings: 0,
        collectionMappings: 0,
        taxonomy: 0,
        preservedApprovals: 0,
      },
    };
  }

  const rawTitles = XLSX.utils.sheet_to_json<RawTitleRecord>(titleSheet, { defval: '' });
  if (rawTitles.length === 0) {
    return {
      valid: false,
      sourceFormat: 'xlsx',
      fileName,
      errors: ['Titles sheet contains zero rows.'],
      warnings: [],
      counts: {
        titles: 0,
        sources: 0,
        genreMappings: 0,
        collectionMappings: 0,
        taxonomy: 0,
        preservedApprovals: 0,
      },
    };
  }

  const headers = Object.keys(rawTitles[0]);
  for (const reqHeader of REQUIRED_TITLE_HEADERS) {
    if (!headers.includes(reqHeader)) {
      errors.push(`Missing required header "${reqHeader}" in Titles sheet.`);
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      sourceFormat: 'xlsx',
      fileName,
      errors,
      warnings: [],
      counts: {
        titles: 0,
        sources: 0,
        genreMappings: 0,
        collectionMappings: 0,
        taxonomy: 0,
        preservedApprovals: 0,
      },
    };
  }

  const rawSources = sourceSheet
    ? XLSX.utils.sheet_to_json<RawSourceRecord>(sourceSheet, { defval: '' })
    : [];
  const rawGenreMappings = genreSheet
    ? XLSX.utils.sheet_to_json<RawGenreMapping>(genreSheet, { defval: '' })
    : [];
  const rawCollectionMappings = collectionSheet
    ? XLSX.utils.sheet_to_json<RawCollectionMapping>(collectionSheet, { defval: '' })
    : [];
  const rawTaxonomy = taxonomySheet
    ? XLSX.utils.sheet_to_json<RawTaxonomyItem>(taxonomySheet, { defval: '' })
    : [];

  const rawExport: RawCatalogueExport = {
    schemaVersion: 1,
    counts: {
      titles: rawTitles.length,
      sources: rawSources.length,
      genreMappings: rawGenreMappings.length,
      collectionMappings: rawCollectionMappings.length,
      taxonomy: rawTaxonomy.length,
    },
    titles: rawTitles,
    sources: rawSources,
    genreMappings: rawGenreMappings,
    collectionMappings: rawCollectionMappings,
    taxonomy: rawTaxonomy,
  };

  const normalizedIncoming = normalizeRawCatalogue(rawExport);
  if (normalizedIncoming.taxonomy.length === 0) {
    normalizedIncoming.taxonomy = existing.taxonomy;
  }

  normalizedIncoming.titles.forEach((t, idx) => {
    if (!t.contentId) errors.push(`Row ${idx + 2} is missing a Content ID.`);
    if (!t.displayTitle) errors.push(`Row ${idx + 2} is missing a Title.`);
  });

  const { merged, preservedApprovals } = mergePreservingEditorialWork(
    normalizedIncoming,
    existing
  );
  const warnings = detectDuplicates(merged);

  return {
    valid: errors.length === 0,
    sourceFormat: 'xlsx',
    fileName,
    errors,
    warnings,
    counts: {
      titles: normalizedIncoming.titles.length,
      sources: normalizedIncoming.sources.length,
      genreMappings: normalizedIncoming.genreMappings.length,
      collectionMappings: normalizedIncoming.collectionMappings.length,
      taxonomy: normalizedIncoming.taxonomy.length,
      preservedApprovals,
    },
    mergedCatalogue: errors.length === 0 ? merged : undefined,
  };
}

/**
 * Parses an editor-supplied CSV or JSON episode list for manual playlist expansion (MP-03).
 * Never scrapes YouTube; strictly validates supplied URLs and keeps new episodes unapproved.
 */
export function parseEditorEpisodeList(
  rawText: string,
  seasonNumber: number,
  defaultLanguage: string
): { episodes: EpisodeRecord[]; errors: string[] } {
  const trimmed = rawText.trim();
  const errors: string[] = [];
  const episodes: EpisodeRecord[] = [];

  if (!trimmed) {
    return { episodes: [], errors: ['Input is empty.'] };
  }

  let rows: Array<{ title?: string; url?: string; episodeNumber?: number; durationMinutes?: number; language?: string }> = [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      rows = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return { episodes: [], errors: ['Invalid JSON episode list.'] };
    }
  } else {
    // CSV / line-delimited: episodeNumber, title, youtubeUrl, durationMinutes(optional)
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    lines.forEach((line, idx) => {
      const parts = line.split(',').map((p) => p.trim());
      if (idx === 0 && /url/i.test(line) && /title/i.test(line)) {
        return; // skip header row
      }
      if (parts.length === 1) {
        rows.push({ episodeNumber: idx + 1, title: `Episode ${idx + 1}`, url: parts[0] });
      } else if (parts.length === 2) {
        rows.push({ episodeNumber: idx + 1, title: parts[0], url: parts[1] });
      } else {
        const epNum = Number.parseInt(parts[0], 10);
        rows.push({
          episodeNumber: Number.isFinite(epNum) ? epNum : idx + 1,
          title: parts[1] || `Episode ${idx + 1}`,
          url: parts[2],
          durationMinutes: parts[3] ? Number.parseFloat(parts[3]) : undefined,
        });
      }
    });
  }

  rows.forEach((row, i) => {
    const parsedUrl = parseYouTubeUrl(row.url);
    if (!parsedUrl.valid || parsedUrl.referenceType !== 'Direct video' || !parsedUrl.videoId) {
      errors.push(`Line ${i + 1}: "${row.url ?? ''}" is not a valid direct YouTube video URL.`);
      return;
    }
    const epNum = row.episodeNumber && row.episodeNumber > 0 ? row.episodeNumber : i + 1;
    episodes.push({
      episodeId: `S${seasonNumber}E${epNum}-${parsedUrl.videoId}`,
      seasonNumber,
      episodeNumber: epNum,
      title: (row.title ?? `Episode ${epNum}`).trim(),
      youtubeUrl: parsedUrl.normalizedUrl,
      videoId: parsedUrl.videoId,
      audioLanguage: row.language?.trim() || defaultLanguage || 'Unknown',
      subtitleLanguages: [],
      durationMinutes:
        typeof row.durationMinutes === 'number' &&
        Number.isFinite(row.durationMinutes) &&
        row.durationMinutes > 0
          ? row.durationMinutes
          : null,
      approvalStatus: 'Review required',
      embeddingStatus: 'Not tested',
      rightsStatus: 'Not verified',
      availabilityStatus: 'Unknown',
      artwork: createDefaultArtworkSlot(),
    });
  });

  return { episodes, errors };
}

export function generateSitemapXml(
  publicCatalogue: NormalizedCatalogue,
  siteBaseUrl = 'https://deenflix.example'
): string {
  const cleanBase = siteBaseUrl.replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);
  const staticPaths = ['/', '/explore', '/search', '/my-list'];

  const urls = [
    ...staticPaths.map(
      (p) =>
        `  <url>\n    <loc>${cleanBase}${p}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`
    ),
    ...publicCatalogue.titles.map(
      (t) =>
        `  <url>\n    <loc>${cleanBase}/title/${encodeURIComponent(t.slug)}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`
    ),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export interface DeploymentZipSummary {
  blob: Blob;
  fileName: string;
  approvedTitlesCount: number;
  approvedSourcesCount: number;
  artworkFilesCount: number;
}

/**
 * Generates a single deployment-ready ZIP containing:
 * - public/data/catalogue.public.json (strictly approved titles & verified videos, relative artwork paths)
 * - public/data/homepage.json (filtered to approved IDs where needed, preserving collection config)
 * - public/data/manifest.json
 * - public/sitemap.xml
 * - public/assets/artwork/<file> (binary optimized artwork files for approved titles)
 * - DEPLOY_README.txt
 */
export async function buildDeploymentZip(
  catalogue: NormalizedCatalogue,
  homepage: HomepageConfig,
  artworkAssets?: StoredArtworkAsset[]
): Promise<DeploymentZipSummary> {
  const allAssets = artworkAssets ?? (await getAllArtworkAssets());
  const assetById = new Map(allAssets.map((a) => [a.assetId, a]));
  const filteredPublic = filterPublicCatalogue(catalogue);
  const zip = new JSZip();

  const exportedAssetManifest: Array<{
    assetId: string;
    contentId: string;
    slot: string;
    relativePath: string;
    mimeType: string;
    sizeBytes: number;
    attributionNote?: string;
  }> = [];

  const attachSlotAsset = (
    contentId: string,
    slotName: string,
    slotConfig: TitleRecord['artwork']['thumbnail']
  ) => {
    if (slotConfig.mode === 'uploaded' && slotConfig.uploadedAssetId) {
      const asset = assetById.get(slotConfig.uploadedAssetId);
      if (asset) {
        const relativePath = buildExportedArtworkRelativePath(asset.fileName);
        zip.file(`public/assets/artwork/${asset.fileName}`, asset.blob);
        exportedAssetManifest.push({
          assetId: asset.assetId,
          contentId,
          slot: slotName,
          relativePath,
          mimeType: asset.mimeType,
          sizeBytes: asset.sizeBytes,
          attributionNote: asset.attributionNote ?? slotConfig.attributionNote,
        });
        return {
          ...slotConfig,
          exportedPath: relativePath,
        };
      }
    }
    return slotConfig;
  };

  const publicTitlesWithPaths: TitleRecord[] = filteredPublic.titles.map((title) => ({
    ...title,
    artwork: {
      thumbnail: attachSlotAsset(title.contentId, 'thumbnail', title.artwork.thumbnail),
      poster: attachSlotAsset(title.contentId, 'poster', title.artwork.poster),
      backdrop: attachSlotAsset(title.contentId, 'backdrop', title.artwork.backdrop),
    },
    seasons: title.seasons.map((season) => ({
      ...season,
      episodes: season.episodes.map((ep) => ({
        ...ep,
        artwork: attachSlotAsset(title.contentId, `episode-${ep.episodeId}`, ep.artwork),
      })),
    })),
  }));

  const finalPublicCatalogue: NormalizedCatalogue = {
    ...filteredPublic,
    titles: publicTitlesWithPaths,
  };

  const approvedSet = new Set(publicTitlesWithPaths.map((t) => t.contentId));
  const publicHomepage: HomepageConfig = {
    ...homepage,
    hero: {
      ...homepage.hero,
      featuredContentId:
        homepage.hero.featuredContentId && approvedSet.has(homepage.hero.featuredContentId)
          ? homepage.hero.featuredContentId
          : publicTitlesWithPaths[0]?.contentId ?? null,
    },
    collections: homepage.collections.map((c) => ({
      ...c,
      titleIds: c.titleIds.filter((id) => approvedSet.has(id)),
    })),
    ramadan: {
      ...homepage.ramadan,
      thirtyDaySlots: homepage.ramadan.thirtyDaySlots.map((slot) => ({
        ...slot,
        contentId: slot.contentId && approvedSet.has(slot.contentId) ? slot.contentId : null,
      })),
      lastTenNightsTitleIds: homepage.ramadan.lastTenNightsTitleIds.filter((id) =>
        approvedSet.has(id)
      ),
      eidTitleIds: homepage.ramadan.eidTitleIds.filter((id) => approvedSet.has(id)),
    },
  };

  const exportedAt = new Date().toISOString();
  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt,
    packageType: 'deenflix-public-deployment',
    counts: {
      approvedTitles: finalPublicCatalogue.titles.length,
      approvedSources: finalPublicCatalogue.sources.length,
      artworkFiles: exportedAssetManifest.length,
    },
    assets: exportedAssetManifest,
  };

  zip.file(
    'public/data/catalogue.public.json',
    JSON.stringify(finalPublicCatalogue, null, 2)
  );
  zip.file('public/data/homepage.json', JSON.stringify(publicHomepage, null, 2));
  zip.file('public/data/manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('public/sitemap.xml', generateSitemapXml(finalPublicCatalogue));
  zip.file(
    'DEPLOY_README.txt',
    [
      'Deenflix Public Deployment Package',
      `Exported: ${exportedAt}`,
      `Approved Titles: ${finalPublicCatalogue.titles.length}`,
      `Approved Video Sources: ${finalPublicCatalogue.sources.length}`,
      `Custom Artwork Files: ${exportedAssetManifest.length}`,
      '',
      'Steps to Publish:',
      '1. Extract this ZIP into the root of your Deenflix repository (overwriting public/data/*, public/assets/artwork/*, and public/sitemap.xml).',
      '2. Run `npm run build:public` to build the public production bundle (which excludes Deenflix Studio and unapproved drafts).',
      '3. Verify the production build locally with `npm run preview`.',
      '4. Deploy the `dist/` directory to your static hosting provider (Netlify, Vercel, or Cloudflare Pages).',
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const dateTag = exportedAt.slice(0, 10).replace(/-/g, '');

  return {
    blob,
    fileName: `deenflix-deploy-${dateTag}.zip`,
    approvedTitlesCount: finalPublicCatalogue.titles.length,
    approvedSourcesCount: finalPublicCatalogue.sources.length,
    artworkFilesCount: exportedAssetManifest.length,
  };
}

/**
 * Exports a FULL Studio backup ZIP containing all 160+ draft records, sources, homepage config,
 * and every uploaded artwork blob in IndexedDB so work can be restored in a clean browser.
 */
export async function buildFullBackupZip(
  catalogue: NormalizedCatalogue,
  homepage: HomepageConfig,
  artworkAssets?: StoredArtworkAsset[]
): Promise<{ blob: Blob; fileName: string }> {
  const allAssets = artworkAssets ?? (await getAllArtworkAssets());
  const zip = new JSZip();
  const exportedAt = new Date().toISOString();

  const assetIndex = allAssets.map((a) => ({
    assetId: a.assetId,
    contentId: a.contentId,
    slot: a.slot,
    episodeId: a.episodeId,
    fileName: a.fileName,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    width: a.width,
    height: a.height,
    attributionNote: a.attributionNote,
    updatedAt: a.updatedAt,
  }));

  zip.file(
    'backup.json',
    JSON.stringify(
      {
        schemaVersion: SCHEMA_VERSION,
        packageType: 'deenflix-full-studio-backup',
        exportedAt,
        catalogue,
        homepage,
        assetIndex,
      },
      null,
      2
    )
  );

  for (const asset of allAssets) {
    zip.file(`artwork/${asset.fileName}`, asset.blob);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const dateTag = exportedAt.slice(0, 10).replace(/-/g, '');
  return {
    blob,
    fileName: `deenflix-studio-backup-${dateTag}.zip`,
  };
}

/**
 * Restores a full Studio backup ZIP (drafts + homepage + IndexedDB artwork blobs).
 */
export async function restoreFullBackupZip(file: Blob): Promise<{
  catalogue: NormalizedCatalogue;
  homepage: HomepageConfig;
  restoredAssetsCount: number;
}> {
  const zip = await JSZip.loadAsync(file);
  const backupFile = zip.file('backup.json');
  if (!backupFile) {
    throw new Error('Backup archive is missing backup.json.');
  }

  const rawText = await backupFile.async('string');
  const parsed = JSON.parse(rawText) as {
    packageType?: string;
    catalogue?: NormalizedCatalogue;
    homepage?: HomepageConfig;
    assetIndex?: Array<Omit<StoredArtworkAsset, 'blob'>>;
  };

  if (parsed.packageType !== 'deenflix-full-studio-backup' || !parsed.catalogue || !parsed.homepage) {
    throw new Error('Selected ZIP is not a valid Deenflix Studio full backup.');
  }

  await clearAllArtworkAssets();
  let restoredAssetsCount = 0;

  if (Array.isArray(parsed.assetIndex)) {
    for (const meta of parsed.assetIndex) {
      const entry = zip.file(`artwork/${meta.fileName}`);
      if (!entry) continue;
      const blob = await entry.async('blob');
      const typedBlob = new Blob([blob], { type: meta.mimeType });
      await saveArtworkAsset({
        ...meta,
        blob: typedBlob,
      });
      restoredAssetsCount += 1;
    }
  }

  return {
    catalogue: parsed.catalogue,
    homepage: parsed.homepage,
    restoredAssetsCount,
  };
}

export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
