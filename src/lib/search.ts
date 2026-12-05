import type { DurationBucket, SortOption, TitleRecord } from '../types/catalogue';

/**
 * Normalizes Latin accents, casing, and Arabic/Urdu script variants
 * for reliable local multilingual search without inventing aliases.
 */
export function normalizeSearchText(input: string): string {
  return (input ?? '')
    .normalize('NFKD')
    // Strip combining diacritical marks (Latin accents)
    .replace(/[\u0300-\u036f]/g, '')
    // Strip Arabic tashkeel/harakat diacritics & tatweel
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    // Normalize Arabic Alef variants (أ إ آ ٱ -> ا)
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    // Normalize Teh Marbuta -> Heh
    .replace(/\u0629/g, '\u0647')
    // Normalize Alef Maksura & Urdu Yeh -> Yeh
    .replace(/[\u0649\u06CC\u06D2]/g, '\u064A')
    // Normalize Urdu Kaf -> Arabic Kaf
    .replace(/\u06A9/g, '\u0643')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export interface SearchFilterCriteria {
  query?: string;
  category?: string;
  genre?: string;
  collection?: string;
  language?: string;
  duration?: DurationBucket;
  sortBy?: SortOption;
}

export const SORT_OPTION_LABELS: Record<SortOption, string> = {
  featured: 'Featured order',
  'title-asc': 'Title (A–Z)',
  shortest: 'Shortest first',
  longest: 'Longest first',
  'series-first': 'Series first',
};

export function isValidSortOption(value: string | null | undefined): value is SortOption {
  return (
    value === 'featured' ||
    value === 'title-asc' ||
    value === 'shortest' ||
    value === 'longest' ||
    value === 'series-first'
  );
}

export function sortTitles(titles: TitleRecord[], sortBy: SortOption): TitleRecord[] {
  if (sortBy === 'featured') return titles;
  const copy = [...titles];
  const hasKnownDuration = (t: TitleRecord) =>
    typeof t.durationMinutes === 'number' &&
    Number.isFinite(t.durationMinutes) &&
    t.durationMinutes > 0;

  switch (sortBy) {
    case 'title-asc':
      return copy.sort((a, b) => a.displayTitle.localeCompare(b.displayTitle));
    case 'shortest':
      return copy.sort((a, b) => {
        const aKnown = hasKnownDuration(a);
        const bKnown = hasKnownDuration(b);
        if (aKnown && !bKnown) return -1;
        if (!aKnown && bKnown) return 1;
        if (aKnown && bKnown && a.durationMinutes !== b.durationMinutes) {
          return (a.durationMinutes ?? 0) - (b.durationMinutes ?? 0);
        }
        return a.displayTitle.localeCompare(b.displayTitle);
      });
    case 'longest':
      return copy.sort((a, b) => {
        const aKnown = hasKnownDuration(a);
        const bKnown = hasKnownDuration(b);
        if (aKnown && !bKnown) return -1;
        if (!aKnown && bKnown) return 1;
        if (aKnown && bKnown && a.durationMinutes !== b.durationMinutes) {
          return (b.durationMinutes ?? 0) - (a.durationMinutes ?? 0);
        }
        return a.displayTitle.localeCompare(b.displayTitle);
      });
    case 'series-first':
      return copy.sort((a, b) => {
        if (a.isSeries !== b.isSeries) return a.isSeries ? -1 : 1;
        return a.displayTitle.localeCompare(b.displayTitle);
      });
    default:
      return copy;
  }
}

/**
 * Evaluates non-overlapping duration buckets:
 * under-15: [0, 15)
 * 15-30:    [15, 30)
 * 30-60:    [30, 60)
 * 60-plus:  [60, Infinity)
 * unknown:  durationMinutes === null || durationMinutes <= 0 (never treated as 0 min)
 */
export function matchesDurationBucket(
  durationMinutes: number | null | undefined,
  bucket: DurationBucket | undefined
): boolean {
  if (!bucket || bucket === 'all') return true;
  const hasKnownDuration =
    typeof durationMinutes === 'number' &&
    Number.isFinite(durationMinutes) &&
    durationMinutes > 0;

  if (bucket === 'unknown') {
    return !hasKnownDuration;
  }
  if (!hasKnownDuration) {
    return false;
  }
  switch (bucket) {
    case 'under-15':
      return durationMinutes < 15;
    case '15-30':
      return durationMinutes >= 15 && durationMinutes < 30;
    case '30-60':
      return durationMinutes >= 30 && durationMinutes < 60;
    case '60-plus':
      return durationMinutes >= 60;
    default:
      return true;
  }
}

export function getTitleDurationLabel(durationMinutes: number | null | undefined): string {
  if (
    typeof durationMinutes !== 'number' ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0
  ) {
    return 'Duration unknown';
  }
  if (durationMinutes < 60) {
    return `${Math.round(durationMinutes)}m`;
  }
  const hrs = Math.floor(durationMinutes / 60);
  const mins = Math.round(durationMinutes % 60);
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function extractUniqueLanguages(titles: TitleRecord[]): string[] {
  const langs = new Set<string>();
  for (const t of titles) {
    for (const lang of t.audioLanguages) {
      const clean = lang.replace(/\s*\(Dub\)$/i, '').trim();
      if (clean) langs.add(clean);
    }
    if (t.languageRecorded && t.languageRecorded !== 'Unknown') {
      // Also preserve simple base languages
      const parts = t.languageRecorded.split(/[;/,]/).map((p) => p.trim());
      for (const p of parts) {
        if (p && !/\bsubs?\b/i.test(p)) {
          langs.add(p.replace(/\bdub\b/i, '').trim());
        }
      }
    }
  }
  return Array.from(langs)
    .filter(Boolean)
    .sort((a, b) => {
      if (a === 'Unknown') return 1;
      if (b === 'Unknown') return -1;
      return a.localeCompare(b);
    });
}

export function searchAndFilterTitles(
  titles: TitleRecord[],
  criteria: SearchFilterCriteria
): TitleRecord[] {
  const normalizedQuery = normalizeSearchText(criteria.query ?? '');
  const queryTokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];
  const catFilter = (criteria.category ?? '').trim().toLowerCase();
  const genreFilter = (criteria.genre ?? '').trim().toLowerCase();
  const collectionFilter = (criteria.collection ?? '').trim().toLowerCase();
  const langFilter = (criteria.language ?? '').trim().toLowerCase();

  const matches: Array<{ title: TitleRecord; relevance: number }> = [];

  for (const title of titles) {
    if (title.archived) continue;

    // Category filter
    if (catFilter && catFilter !== 'all') {
      if (title.browseCategory.toLowerCase() !== catFilter) continue;
    }

    // Genre filter
    if (genreFilter && genreFilter !== 'all') {
      const hasGenre =
        title.genres.some((g) => g.toLowerCase() === genreFilter) ||
        title.genreIds.some((id) => id.toLowerCase() === genreFilter);
      if (!hasGenre) continue;
    }

    // Collection filter
    if (collectionFilter && collectionFilter !== 'all') {
      const hasCollection =
        title.collections.some((c) => c.toLowerCase() === collectionFilter) ||
        title.collectionIds.some((id) => id.toLowerCase() === collectionFilter);
      if (!hasCollection) continue;
    }

    // Language filter
    if (langFilter && langFilter !== 'all') {
      const recordedNorm = title.languageRecorded.toLowerCase();
      const audioMatch = title.audioLanguages.some((l) =>
        l.toLowerCase().includes(langFilter)
      );
      if (!audioMatch && !recordedNorm.includes(langFilter)) continue;
    }

    // Duration filter
    if (!matchesDurationBucket(title.durationMinutes, criteria.duration)) {
      continue;
    }

    // Query search
    if (queryTokens.length === 0) {
      matches.push({ title, relevance: 0 });
      continue;
    }

    const titleNorm = normalizeSearchText(title.displayTitle);
    const origNorm = normalizeSearchText(title.originalTitle);
    const aliasNorm = normalizeSearchText(title.aliases.join(' '));
    const providerNorm = normalizeSearchText(title.providerName);
    const metaNorm = normalizeSearchText(
      [
        title.contentId,
        title.browseCategory,
        title.format,
        ...title.genres,
        ...title.collections,
        title.languageRecorded,
        ...title.audioLanguages,
        ...title.subtitleLanguages,
        title.synopsis,
      ].join(' ')
    );

    const combined = `${titleNorm} ${origNorm} ${aliasNorm} ${providerNorm} ${metaNorm}`;
    const allTokensMatch = queryTokens.every((token) => combined.includes(token));
    if (!allTokensMatch) continue;

    let relevance = 1;
    if (titleNorm === normalizedQuery || origNorm === normalizedQuery) {
      relevance = 100;
    } else if (titleNorm.startsWith(normalizedQuery)) {
      relevance = 80;
    } else if (titleNorm.includes(normalizedQuery) || origNorm.includes(normalizedQuery)) {
      relevance = 60;
    } else if (aliasNorm.includes(normalizedQuery)) {
      relevance = 50;
    } else if (providerNorm.includes(normalizedQuery)) {
      relevance = 40;
    } else {
      relevance = 20;
    }

    matches.push({ title, relevance });
  }

  if (queryTokens.length > 0) {
    matches.sort((a, b) => {
      if (b.relevance !== a.relevance) return b.relevance - a.relevance;
      return a.title.displayTitle.localeCompare(b.title.displayTitle);
    });
  }

  const sorted = matches.map((m) => m.title);
  return criteria.sortBy && criteria.sortBy !== 'featured'
    ? sortTitles(sorted, criteria.sortBy)
    : sorted;
}
