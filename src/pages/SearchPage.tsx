import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, Compass, RefreshCw, Search as SearchIcon, ShieldCheck, X } from 'lucide-react';
import { ContentCard } from '../components/ContentCard';
import { DiscoveredVideoCard } from '../components/DiscoveredVideoCard';
import { FilterBar } from '../components/FilterBar';
import { useCatalogue } from '../context/CatalogueContext';
import {
  annotateCatalogueDuplicates,
  DISCOVERY_MODE_META,
  isValidDiscoveryMode,
} from '../lib/discoveryConfig';
import {
  extractUniqueLanguages,
  isValidSortOption,
  searchAndFilterTitles,
} from '../lib/search';
import { usePageMeta } from '../lib/seo';
import {
  runYouTubeDiscovery,
  type DiscoveryApiResponse,
} from '../lib/youtubeDiscoveryClient';
import type { DiscoveryMode, DurationBucket, SortOption } from '../types/catalogue';

const DISCOVERY_MODES: DiscoveryMode[] = [
  'curated-only',
  'trusted-channels',
  'extended-filtered',
];

export function SearchPage() {
  const {
    activeCatalogue,
    viewMode,
    studioEnabled,
    setViewMode,
    discoverySettings,
  } = useCatalogue();
  const [searchParams, setSearchParams] = useSearchParams();

  const query = searchParams.get('q') ?? '';
  const selectedCategory = searchParams.get('category') || 'all';
  const selectedGenre = searchParams.get('genre') || 'all';
  const selectedLanguage = searchParams.get('language') || 'all';
  const selectedDuration = (searchParams.get('duration') as DurationBucket) || 'all';
  const rawSort = searchParams.get('sort');
  const selectedSort: SortOption = isValidSortOption(rawSort) ? rawSort : 'featured';
  const rawMode = searchParams.get('mode');
  const activeMode: DiscoveryMode = isValidDiscoveryMode(rawMode)
    ? rawMode
    : discoverySettings.defaultMode;
  const discoverParam = searchParams.get('discover') === '1';

  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryResult, setDiscoveryResult] = useState<DiscoveryApiResponse | null>(null);
  const [hasSubmittedDiscovery, setHasSubmittedDiscovery] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const autoTriggeredKeyRef = useRef<string>('');

  usePageMeta(
    query ? `Search: ${query}` : 'Search',
    'Search the curated Deenflix catalogue and explicitly discover filtered YouTube videos.'
  );

  const categories = useMemo(
    () => activeCatalogue.taxonomy.filter((t) => t.type === 'Browse category'),
    [activeCatalogue.taxonomy]
  );
  const genres = useMemo(
    () => activeCatalogue.taxonomy.filter((t) => t.type === 'Genre'),
    [activeCatalogue.taxonomy]
  );
  const languages = useMemo(
    () => extractUniqueLanguages(activeCatalogue.titles),
    [activeCatalogue.titles]
  );

  // 1. Instant local Deenflix catalogue results
  const results = useMemo(
    () =>
      searchAndFilterTitles(activeCatalogue.titles, {
        query,
        category: selectedCategory,
        genre: selectedGenre,
        language: selectedLanguage,
        duration: selectedDuration,
        sortBy: selectedSort,
      }),
    [
      activeCatalogue.titles,
      query,
      selectedCategory,
      selectedGenre,
      selectedLanguage,
      selectedDuration,
      selectedSort,
    ]
  );

  const annotatedDiscoveryItems = useMemo(() => {
    if (!discoveryResult?.items?.length) return [];
    return annotateCatalogueDuplicates(
      discoveryResult.items,
      activeCatalogue.titles,
      activeCatalogue.sources
    );
  }, [discoveryResult, activeCatalogue.titles, activeCatalogue.sources]);

  const executeDiscovery = useCallback(
    async (targetQuery: string, targetMode: DiscoveryMode, targetDuration: DurationBucket) => {
      const cleanQuery = targetQuery.trim();
      if (!cleanQuery || targetMode === 'curated-only') {
        abortRef.current?.abort();
        setDiscoveryLoading(false);
        setDiscoveryResult(null);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setHasSubmittedDiscovery(true);
      setDiscoveryLoading(true);
      try {
        const res = await runYouTubeDiscovery({
          query: cleanQuery,
          mode: targetMode,
          durationBucket: targetDuration,
          settings: discoverySettings,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setDiscoveryResult(res);
          setDiscoveryLoading(false);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setDiscoveryLoading(false);
        }
      }
    },
    [discoverySettings]
  );

  // Trigger automatically ONLY when explicitly requested via ?discover=1 (e.g., submitting Header search)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      abortRef.current?.abort();
      setDiscoveryLoading(false);
      setDiscoveryResult(null);
      setHasSubmittedDiscovery(false);
      autoTriggeredKeyRef.current = '';
      return;
    }

    if (discoverParam && activeMode !== 'curated-only') {
      const key = `${trimmed}::${activeMode}::${selectedDuration}`;
      if (autoTriggeredKeyRef.current !== key) {
        autoTriggeredKeyRef.current = key;
        executeDiscovery(trimmed, activeMode, selectedDuration);
      }
    }
  }, [discoverParam, query, activeMode, selectedDuration, executeDiscovery]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    if (key === 'q') {
      next.delete('discover');
    }
    setSearchParams(next, { replace: key === 'q' });
  };

  const resetAll = () => {
    abortRef.current?.abort();
    setDiscoveryLoading(false);
    setDiscoveryResult(null);
    setHasSubmittedDiscovery(false);
    autoTriggeredKeyRef.current = '';
    setSearchParams(new URLSearchParams());
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (activeMode === 'curated-only') return;
    const next = new URLSearchParams(searchParams);
    next.set('discover', '1');
    setSearchParams(next, { replace: true });
    autoTriggeredKeyRef.current = `${trimmed}::${activeMode}::${selectedDuration}`;
    executeDiscovery(trimmed, activeMode, selectedDuration);
  };

  const handleModeChange = (nextMode: DiscoveryMode) => {
    const next = new URLSearchParams(searchParams);
    next.set('mode', nextMode);
    if (nextMode === 'curated-only') {
      next.delete('discover');
      abortRef.current?.abort();
      setDiscoveryLoading(false);
      setDiscoveryResult(null);
      setSearchParams(next, { replace: true });
      return;
    }

    const trimmed = query.trim();
    if ((hasSubmittedDiscovery || discoverParam) && trimmed) {
      next.set('discover', '1');
      autoTriggeredKeyRef.current = `${trimmed}::${nextMode}::${selectedDuration}`;
      setSearchParams(next, { replace: true });
      executeDiscovery(trimmed, nextMode, selectedDuration);
    } else {
      setSearchParams(next, { replace: true });
    }
  };

  const handleDurationChange = (nextDuration: DurationBucket) => {
    const next = new URLSearchParams(searchParams);
    if (!nextDuration || nextDuration === 'all') {
      next.delete('duration');
    } else {
      next.set('duration', nextDuration);
    }
    setSearchParams(next);

    const trimmed = query.trim();
    if ((hasSubmittedDiscovery || discoverParam) && trimmed && activeMode !== 'curated-only') {
      autoTriggeredKeyRef.current = `${trimmed}::${activeMode}::${nextDuration}`;
      executeDiscovery(trimmed, activeMode, nextDuration);
    }
  };

  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedCategory !== 'all' ||
    selectedGenre !== 'all' ||
    selectedLanguage !== 'all' ||
    selectedDuration !== 'all';

  const trimmedQuery = query.trim();
  const isStaleDiscovery =
    Boolean(discoveryResult) &&
    discoveryResult?.query.trim().toLowerCase() !== trimmedQuery.toLowerCase();

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-8 sm:py-10 space-y-8">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#F5F5F7]">
              Search
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
              Instant search across Deenflix curated titles, plus explicit filtered YouTube discovery.
            </p>
          </div>
          {studioEnabled && (
            <Link
              to="/studio"
              className="text-xs font-medium text-[#A1A1AA] hover:text-white underline underline-offset-4 whitespace-nowrap"
            >
              Manage YouTube Sources in Studio
            </Link>
          )}
        </div>

        {/* Hybrid Search Input + Explicit Submit */}
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5 max-w-3xl">
          <div className="relative flex-1">
            <SearchIcon
              className="w-5 h-5 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="deenflix-search-input" className="sr-only">
              Search titles, genres, providers, or discover on YouTube
            </label>
            <input
              id="deenflix-search-input"
              type="search"
              dir="auto"
              value={query}
              onChange={(e) => updateParam('q', e.target.value)}
              placeholder="Search titles, speakers, or press Enter to discover on YouTube (e.g. Bilal the movie)..."
              className="w-full min-h-[48px] pl-11 pr-11 rounded-[4px] bg-[#101012] border border-white/15 text-sm sm:text-base text-[#F5F5F7] placeholder:text-[#71717A] focus:border-white/55 focus:outline-none transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => updateParam('q', '')}
                aria-label="Clear search query"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {activeMode !== 'curated-only' && (
            <button
              type="submit"
              disabled={!trimmedQuery || discoveryLoading}
              className="min-h-[48px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed text-[#080808] text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors shrink-0"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>{discoveryLoading ? 'Searching YouTube...' : 'Discover on YouTube'}</span>
            </button>
          )}
        </form>

        {/* Discovery Mode Selector */}
        <div className="space-y-1.5">
          <div
            role="group"
            aria-label="Discovery search mode"
            className="flex flex-wrap items-center gap-2"
          >
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA] mr-1">
              Discovery Mode:
            </span>
            {DISCOVERY_MODES.map((modeKey) => {
              const active = activeMode === modeKey;
              return (
                <button
                  key={modeKey}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleModeChange(modeKey)}
                  className={`min-h-[38px] px-3.5 rounded-[4px] text-xs font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#080808] border-white'
                      : 'bg-[#141416] text-[#D4D4D8] border-white/12 hover:bg-[#222226] hover:text-white'
                  }`}
                >
                  {DISCOVERY_MODE_META[modeKey].label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[#A1A1AA]">
            {DISCOVERY_MODE_META[activeMode].description}
          </p>
        </div>

        {!hasActiveFilters && categories.length > 0 && (
          <div className="rail-scroll flex items-center gap-2 overflow-x-auto pt-1 pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => updateParam('category', cat.label)}
                className="min-h-[36px] px-3.5 rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/[0.1] text-xs sm:text-[13px] font-medium text-[#D4D4D8] hover:text-white whitespace-nowrap transition-colors"
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <FilterBar
        categories={categories}
        genres={genres}
        languages={languages}
        selectedCategory={selectedCategory}
        selectedGenre={selectedGenre}
        selectedLanguage={selectedLanguage}
        selectedDuration={selectedDuration}
        selectedSort={selectedSort}
        activeQuery={query}
        resultCount={results.length}
        onCategoryChange={(v) => updateParam('category', v)}
        onGenreChange={(v) => updateParam('genre', v)}
        onLanguageChange={(v) => updateParam('language', v)}
        onDurationChange={handleDurationChange}
        onSortChange={(v) => updateParam('sort', v === 'featured' ? 'all' : v)}
        onClearQuery={() => updateParam('q', '')}
        onReset={resetAll}
      />

      {/* Section 1: From Deenflix (Instant Curated Catalogue) */}
      <section aria-labelledby="from-deenflix-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.08] pb-2.5">
          <div>
            <h2
              id="from-deenflix-heading"
              className="text-lg sm:text-2xl font-bold text-[#F5F5F7]"
            >
              From Deenflix
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Instant results from the curated Deenflix catalogue
            </p>
          </div>
          <span className="text-xs font-medium text-[#A1A1AA] tabular-nums">
            {results.length} {results.length === 1 ? 'title' : 'titles'}
          </span>
        </div>

        {results.length === 0 ? (
          <div className="rounded-md bg-[#101012] border border-white/[0.08] p-7 sm:p-10 text-center space-y-4">
            <h3 className="text-base sm:text-lg font-bold text-[#F5F5F7]">
              {activeCatalogue.titles.length === 0 && viewMode === 'public'
                ? 'No approved public titles to search yet'
                : `No curated Deenflix titles match "${query || 'your selected filters'}"`}
            </h3>
            <p className="text-sm text-[#A1A1AA] max-w-lg mx-auto">
              {activeCatalogue.titles.length === 0 && viewMode === 'public'
                ? 'Once titles are manually approved and exported from Deenflix Studio, they will appear here.'
                : activeMode !== 'curated-only' && trimmedQuery
                ? 'You can discover external videos below using Deenflix Discovery or adjust your filters.'
                : 'Check spelling, try searching by genre or language, or reset all active filters.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {trimmedQuery && activeMode !== 'curated-only' && (
                <button
                  type="button"
                  onClick={() => executeDiscovery(trimmedQuery, activeMode, selectedDuration)}
                  className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Compass className="w-4 h-4" aria-hidden="true" />
                  <span>Discover “{trimmedQuery}” on YouTube</span>
                </button>
              )}
              {activeCatalogue.titles.length > 0 ? (
                <button
                  type="button"
                  onClick={resetAll}
                  className="min-h-[44px] px-5 rounded-[4px] bg-[#1C1C20] hover:bg-[#26262C] border border-white/15 text-[#F5F5F7] text-sm font-semibold"
                >
                  Clear search and filters
                </button>
              ) : studioEnabled ? (
                <button
                  type="button"
                  onClick={() => setViewMode('draft-preview')}
                  className="min-h-[44px] px-5 rounded-[4px] bg-[#262626] text-[#F5F5F7] text-sm font-semibold"
                >
                  Preview Draft Catalogue
                </button>
              ) : (
                <Link
                  to="/explore"
                  className="min-h-[44px] px-5 rounded-[4px] bg-[#262626] text-[#F5F5F7] text-sm font-semibold inline-flex items-center"
                >
                  Explore categories
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-3 gap-y-8 sm:gap-x-4 sm:gap-y-10">
            {results.map((title) => (
              <ContentCard key={title.contentId} title={title} layout="landscape" />
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Discover on YouTube (Explicitly Triggered External Results) */}
      <section aria-labelledby="discover-youtube-heading" className="space-y-4 pt-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.08] pb-2.5">
          <div className="space-y-0.5">
            <h2
              id="discover-youtube-heading"
              className="text-lg sm:text-2xl font-bold text-[#F5F5F7]"
            >
              Discover on YouTube
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Filtered external results · Not automatically approved or religiously verified by Deenflix
            </p>
          </div>

          {activeMode !== 'curated-only' && trimmedQuery && (
            <span className="text-xs font-medium text-[#A1A1AA]">
              Mode: {DISCOVERY_MODE_META[activeMode].label}
              {discoveryResult?.cached ? ' · Cached' : ''}
            </span>
          )}
        </div>

        {activeMode === 'curated-only' ? (
          <div className="rounded-md bg-[#101012] border border-white/[0.08] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#F5F5F7]">
                External YouTube discovery is turned off (Curated only)
              </p>
              <p className="text-xs text-[#A1A1AA]">
                Switch to Trusted channel discovery to search vetted Islamic channels on YouTube.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleModeChange('trusted-channels')}
              className="min-h-[40px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-bold whitespace-nowrap shrink-0"
            >
              Enable Trusted Channel Discovery
            </button>
          </div>
        ) : !trimmedQuery ? (
          <div className="rounded-md bg-[#101012] border border-white/[0.08] p-6 sm:p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[#F5F5F7]">
              Enter a search query to discover filtered YouTube videos
            </p>
            <p className="text-xs text-[#A1A1AA] max-w-lg mx-auto">
              External YouTube searches only run after you submit your query or click Discover on YouTube, preserving quota and keeping local browsing instant.
            </p>
          </div>
        ) : discoveryLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-[6px] bg-[#101012] border border-white/[0.08] overflow-hidden animate-pulse"
              >
                <div className="aspect-video bg-[#18181B]" />
                <div className="p-3.5 space-y-2">
                  <div className="h-3 w-2/3 bg-[#1E1E22] rounded" />
                  <div className="h-4 w-full bg-[#1E1E22] rounded" />
                  <div className="h-3 w-1/2 bg-[#1E1E22] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : !discoveryResult || isStaleDiscovery ? (
          <div className="rounded-md bg-[#101012] border border-white/[0.08] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#F5F5F7]">
                Ready to search YouTube for “{trimmedQuery}”
              </p>
              <p className="text-xs text-[#A1A1AA]">
                Active filter: {DISCOVERY_MODE_META[activeMode].label} · Region {discoverySettings.regionCode} · SafeSearch Strict
              </p>
            </div>
            <button
              type="button"
              onClick={() => executeDiscovery(trimmedQuery, activeMode, selectedDuration)}
              className="min-h-[42px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Discover on YouTube</span>
            </button>
          </div>
        ) : !discoveryResult.ok ? (
          <div
            role="status"
            className="rounded-md bg-[#141213] border border-[#E50914]/35 p-6 sm:p-8 space-y-3"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-sm sm:text-base font-bold text-[#F5F5F7]">
                  {discoveryResult.errorCode === 'MISSING_API_KEY'
                    ? 'YouTube API key not configured on server'
                    : discoveryResult.errorCode === 'QUOTA_EXHAUSTED'
                    ? 'YouTube discovery daily quota reached'
                    : discoveryResult.errorCode === 'RATE_LIMITED'
                    ? 'Discovery requests temporarily rate-limited'
                    : 'External YouTube discovery unavailable'}
                </h3>
                <p className="text-xs sm:text-sm text-[#A1A1AA]">
                  {discoveryResult.message ||
                    'Unable to fetch external YouTube results right now. Curated Deenflix catalogue results above remain unaffected.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => executeDiscovery(trimmedQuery, activeMode, selectedDuration)}
                className="min-h-[38px] px-4 rounded-[4px] bg-[#1F1F24] hover:bg-[#2A2A32] border border-white/15 text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry Discovery</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {discoveryResult.fullMovieIntent && (
              <div className="rounded-[4px] bg-[#101012] border border-white/[0.08] px-4 py-3 flex items-start gap-2.5 text-xs text-[#D4D4D8]">
                <ShieldCheck className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  Movie-length intent detected: results tagged{' '}
                  <strong className="text-white">Full-Length</strong> (45+ minutes) are prioritized above{' '}
                  <strong className="text-white">Clip / Trailer</strong> uploads. External YouTube uploads are not represented as official feature releases or religiously verified titles.
                </p>
              </div>
            )}

            {discoveryResult.warnings && discoveryResult.warnings.length > 0 && (
              <div className="rounded-[4px] bg-[#121215] border border-white/10 px-4 py-2.5 text-xs text-[#A1A1AA]">
                {discoveryResult.warnings.join(' ')}
              </div>
            )}

            {annotatedDiscoveryItems.length === 0 ? (
              <div className="rounded-md bg-[#101012] border border-white/[0.08] p-7 text-center space-y-3">
                <h3 className="text-base font-bold text-[#F5F5F7]">
                  No filtered YouTube videos matched “{trimmedQuery}”
                </h3>
                <p className="text-xs sm:text-sm text-[#A1A1AA] max-w-lg mx-auto">
                  {activeMode === 'trusted-channels'
                    ? 'None of your enabled trusted channels returned embeddable matches for this query. You can widen the search using Extended filtered YouTube discovery.'
                    : 'No public embeddable results passed your duration, blocked-channel, and excluded-keyword filters.'}
                </p>
                {activeMode === 'trusted-channels' && (
                  <button
                    type="button"
                    onClick={() => handleModeChange('extended-filtered')}
                    className="min-h-[40px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-bold"
                  >
                    Try Extended Filtered YouTube Discovery
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {annotatedDiscoveryItems.map((video) => (
                    <DiscoveredVideoCard key={video.videoId} video={video} />
                  ))}
                </div>

                {activeMode === 'trusted-channels' && annotatedDiscoveryItems.length < 4 && (
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 rounded-[4px] bg-[#101012] border border-white/[0.08] px-4 py-3">
                    <p className="text-xs text-[#A1A1AA]">
                      Showing matches exclusively from your Trusted Channel allowlist.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleModeChange('extended-filtered')}
                      className="min-h-[36px] px-3.5 rounded-[4px] bg-[#1C1C20] hover:bg-[#26262C] border border-white/15 text-xs font-semibold text-[#F5F5F7] whitespace-nowrap"
                    >
                      Search broader filtered YouTube
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
