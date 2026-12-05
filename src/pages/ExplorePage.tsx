import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ContentCard } from '../components/ContentCard';
import { FilterBar } from '../components/FilterBar';
import { useCatalogue } from '../context/CatalogueContext';
import {
  extractUniqueLanguages,
  isValidSortOption,
  searchAndFilterTitles,
} from '../lib/search';
import { usePageMeta } from '../lib/seo';
import type { DurationBucket, SortOption } from '../types/catalogue';

export function ExplorePage() {
  const { activeCatalogue, viewMode, studioEnabled, setViewMode } = useCatalogue();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedCategory = searchParams.get('category') || 'all';
  const selectedGenre = searchParams.get('genre') || 'all';
  const selectedCollection = searchParams.get('collection') || 'all';
  const selectedLanguage = searchParams.get('language') || 'all';
  const selectedDuration = (searchParams.get('duration') as DurationBucket) || 'all';
  const rawSort = searchParams.get('sort');
  const selectedSort: SortOption = isValidSortOption(rawSort) ? rawSort : 'featured';

  const heading =
    selectedCollection !== 'all'
      ? selectedCollection
      : selectedCategory !== 'all'
      ? selectedCategory
      : selectedGenre !== 'all'
      ? selectedGenre
      : 'Explore Catalogue';

  usePageMeta(heading, `Browse ${heading} on Deenflix.`);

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

  const filteredTitles = useMemo(
    () =>
      searchAndFilterTitles(activeCatalogue.titles, {
        category: selectedCategory,
        genre: selectedGenre,
        collection: selectedCollection,
        language: selectedLanguage,
        duration: selectedDuration,
        sortBy: selectedSort,
      }),
    [
      activeCatalogue.titles,
      selectedCategory,
      selectedGenre,
      selectedCollection,
      selectedLanguage,
      selectedDuration,
      selectedSort,
    ]
  );

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next);
  };

  const resetAll = () => {
    setSearchParams(new URLSearchParams());
  };

  // Consistent Netflix 16:9 widescreen thumbnail grid across all browse categories

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-8 sm:py-10 space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#F5F5F7]">
          {heading}
        </h1>
        {selectedCollection !== 'all' && (
          <div className="flex items-center gap-3 text-xs sm:text-sm text-[#A1A1AA]">
            <span>Showing collection: {selectedCollection}</span>
            <button
              type="button"
              onClick={() => updateParam('collection', 'all')}
              className="text-[#F5F5F7] underline underline-offset-4 hover:text-white"
            >
              Clear collection
            </button>
          </div>
        )}
      </div>

      {/* Category quick selector */}
      <div
        role="tablist"
        aria-label="Browse categories"
        className="rail-scroll flex items-center gap-2 overflow-x-auto pb-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategory === 'all'}
          onClick={() => updateParam('category', 'all')}
          className={`min-h-[38px] px-3.5 rounded-[4px] text-xs sm:text-sm font-medium whitespace-nowrap transition-colors border ${
            selectedCategory === 'all'
              ? 'bg-[#F5F5F7] text-[#080808] border-[#F5F5F7] font-semibold'
              : 'bg-[#111113] text-[#D4D4D8] border-white/[0.12] hover:bg-[#1E1E22] hover:text-white'
          }`}
        >
          All
        </button>
        {categories.map((cat) => {
          const active = selectedCategory === cat.label;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => updateParam('category', cat.label)}
              className={`min-h-[38px] px-3.5 rounded-[4px] text-xs sm:text-sm font-medium whitespace-nowrap transition-colors border ${
                active
                  ? 'bg-[#F5F5F7] text-[#080808] border-[#F5F5F7] font-semibold'
                  : 'bg-[#111113] text-[#D4D4D8] border-white/[0.12] hover:bg-[#1E1E22] hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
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
        activeCollection={selectedCollection}
        resultCount={filteredTitles.length}
        onCategoryChange={(v) => updateParam('category', v)}
        onGenreChange={(v) => updateParam('genre', v)}
        onLanguageChange={(v) => updateParam('language', v)}
        onDurationChange={(v) => updateParam('duration', v)}
        onSortChange={(v) => updateParam('sort', v === 'featured' ? 'all' : v)}
        onClearCollection={() => updateParam('collection', 'all')}
        onReset={resetAll}
      />

      {filteredTitles.length === 0 ? (
        <div className="rounded-md bg-[#101012] border border-white/[0.08] p-8 sm:p-12 text-center space-y-4">
          <h2 className="text-lg sm:text-xl font-bold text-[#F5F5F7]">
            {activeCatalogue.titles.length === 0 && viewMode === 'public'
              ? 'No approved public titles available yet'
              : 'No matching titles found'}
          </h2>
          <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
            {activeCatalogue.titles.length === 0 && viewMode === 'public'
              ? 'The public catalogue starts empty until titles and sources are manually verified and approved.'
              : 'Try broadening your category, genre, language, or duration filters.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {activeCatalogue.titles.length > 0 ? (
              <button
                type="button"
                onClick={resetAll}
                className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-semibold"
              >
                Reset filters
              </button>
            ) : studioEnabled ? (
              <>
                <button
                  type="button"
                  onClick={() => setViewMode('draft-preview')}
                  className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-semibold"
                >
                  Preview Draft Catalogue
                </button>
                <Link
                  to="/studio"
                  className="min-h-[44px] px-5 rounded-[4px] bg-[#262626] hover:bg-[#333333] text-[#F5F5F7] text-sm font-semibold inline-flex items-center"
                >
                  Open Studio
                </Link>
              </>
            ) : (
              <Link
                to="/"
                className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] text-[#080808] text-sm font-semibold inline-flex items-center"
              >
                Back to Home
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-3 gap-y-8 sm:gap-x-4 sm:gap-y-10">
          {filteredTitles.map((title) => (
            <ContentCard
              key={title.contentId}
              title={title}
              layout="landscape"
            />
          ))}
        </div>
      )}
    </div>
  );
}
