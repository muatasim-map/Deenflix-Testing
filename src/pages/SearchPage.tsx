import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, X } from 'lucide-react';
import { ContentCard } from '../components/ContentCard';
import { FilterBar } from '../components/FilterBar';
import { useCatalogue } from '../context/CatalogueContext';
import { extractUniqueLanguages, searchAndFilterTitles } from '../lib/search';
import { usePageMeta } from '../lib/seo';
import type { DurationBucket } from '../types/catalogue';

export function SearchPage() {
  const { activeCatalogue, viewMode, studioEnabled, setViewMode } = useCatalogue();
  const [searchParams, setSearchParams] = useSearchParams();

  const query = searchParams.get('q') ?? '';
  const selectedCategory = searchParams.get('category') || 'all';
  const selectedGenre = searchParams.get('genre') || 'all';
  const selectedLanguage = searchParams.get('language') || 'all';
  const selectedDuration = (searchParams.get('duration') as DurationBucket) || 'all';

  usePageMeta(query ? `Search: ${query}` : 'Search', 'Search the Deenflix catalogue by title, genre, language, or speaker.');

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

  const results = useMemo(
    () =>
      searchAndFilterTitles(activeCatalogue.titles, {
        query,
        category: selectedCategory,
        genre: selectedGenre,
        language: selectedLanguage,
        duration: selectedDuration,
      }),
    [
      activeCatalogue.titles,
      query,
      selectedCategory,
      selectedGenre,
      selectedLanguage,
      selectedDuration,
    ]
  );

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: key === 'q' });
  };

  const resetAll = () => {
    setSearchParams(new URLSearchParams());
  };

  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedCategory !== 'all' ||
    selectedGenre !== 'all' ||
    selectedLanguage !== 'all' ||
    selectedDuration !== 'all';

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-8 sm:py-10 space-y-6">
      <div className="space-y-4">
        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#F5F5F7]">
          Search
        </h1>

        <div className="relative max-w-2xl">
          <SearchIcon
            className="w-5 h-5 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="deenflix-search-input" className="sr-only">
            Search titles, genres, providers, or languages
          </label>
          <input
            id="deenflix-search-input"
            type="search"
            dir="auto"
            value={query}
            onChange={(e) => updateParam('q', e.target.value)}
            placeholder="Search by title, speaker, genre, language, or Arabic/Urdu script..."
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
        resultCount={results.length}
        onCategoryChange={(v) => updateParam('category', v)}
        onGenreChange={(v) => updateParam('genre', v)}
        onLanguageChange={(v) => updateParam('language', v)}
        onDurationChange={(v) => updateParam('duration', v)}
        onReset={resetAll}
      />

      {results.length === 0 ? (
        <div className="rounded-md bg-[#101012] border border-white/[0.08] p-8 sm:p-12 text-center space-y-4">
          <h2 className="text-lg sm:text-xl font-bold text-[#F5F5F7]">
            {activeCatalogue.titles.length === 0 && viewMode === 'public'
              ? 'No approved public titles to search yet'
              : `No results for "${query || 'your selected filters'}"`}
          </h2>
          <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
            {activeCatalogue.titles.length === 0 && viewMode === 'public'
              ? 'Once titles are manually approved and exported from Deenflix Studio, they will appear here.'
              : 'Check spelling, try searching by genre or language, or reset all active filters.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {activeCatalogue.titles.length > 0 ? (
              <button
                type="button"
                onClick={resetAll}
                className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-semibold"
              >
                Clear search and filters
              </button>
            ) : studioEnabled ? (
              <button
                type="button"
                onClick={() => setViewMode('draft-preview')}
                className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-semibold"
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
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {results.map((title) => (
            <ContentCard key={title.contentId} title={title} layout="landscape" />
          ))}
        </div>
      )}
    </div>
  );
}
