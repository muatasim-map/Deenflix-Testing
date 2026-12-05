import { ChevronDown, RotateCcw, X } from 'lucide-react';
import { SORT_OPTION_LABELS } from '../lib/search';
import type { DurationBucket, SortOption, TaxonomyEntry } from '../types/catalogue';

interface FilterBarProps {
  categories: TaxonomyEntry[];
  genres: TaxonomyEntry[];
  languages: string[];
  selectedCategory: string;
  selectedGenre: string;
  selectedLanguage: string;
  selectedDuration: DurationBucket;
  selectedSort?: SortOption;
  activeCollection?: string;
  activeQuery?: string;
  resultCount: number;
  onCategoryChange: (value: string) => void;
  onGenreChange: (value: string) => void;
  onLanguageChange: (value: string) => void;
  onDurationChange: (value: DurationBucket) => void;
  onSortChange?: (value: SortOption) => void;
  onClearCollection?: () => void;
  onClearQuery?: () => void;
  onReset: () => void;
}

const DURATION_OPTIONS: Array<{ value: DurationBucket; label: string }> = [
  { value: 'all', label: 'Any duration' },
  { value: 'under-15', label: 'Under 15m' },
  { value: '15-30', label: '15–30m' },
  { value: '30-60', label: '30–60m' },
  { value: '60-plus', label: '60+m' },
  { value: 'unknown', label: 'Unknown duration' },
];

const DURATION_LABEL_MAP: Record<DurationBucket, string> = {
  all: 'Any duration',
  'under-15': 'Under 15m',
  '15-30': '15–30m',
  '30-60': '30–60m',
  '60-plus': '60+m',
  unknown: 'Unknown duration',
};

export function FilterBar({
  categories,
  genres,
  languages,
  selectedCategory,
  selectedGenre,
  selectedLanguage,
  selectedDuration,
  selectedSort = 'featured',
  activeCollection = 'all',
  activeQuery = '',
  resultCount,
  onCategoryChange,
  onGenreChange,
  onLanguageChange,
  onDurationChange,
  onSortChange,
  onClearCollection,
  onClearQuery,
  onReset,
}: FilterBarProps) {
  const activeChips: Array<{ key: string; label: string; onClear: () => void }> = [];

  if (activeQuery.trim() && onClearQuery) {
    activeChips.push({
      key: 'query',
      label: `Search: "${activeQuery.trim()}"`,
      onClear: onClearQuery,
    });
  }
  if (activeCollection && activeCollection !== 'all' && onClearCollection) {
    activeChips.push({
      key: 'collection',
      label: `Collection: ${activeCollection}`,
      onClear: onClearCollection,
    });
  }
  if (selectedCategory !== 'all') {
    activeChips.push({
      key: 'category',
      label: `Category: ${selectedCategory}`,
      onClear: () => onCategoryChange('all'),
    });
  }
  if (selectedGenre !== 'all') {
    activeChips.push({
      key: 'genre',
      label: `Genre: ${selectedGenre}`,
      onClear: () => onGenreChange('all'),
    });
  }
  if (selectedLanguage !== 'all') {
    activeChips.push({
      key: 'language',
      label: `Language: ${selectedLanguage}`,
      onClear: () => onLanguageChange('all'),
    });
  }
  if (selectedDuration !== 'all') {
    activeChips.push({
      key: 'duration',
      label: `Duration: ${DURATION_LABEL_MAP[selectedDuration]}`,
      onClear: () => onDurationChange('all'),
    });
  }
  if (selectedSort !== 'featured' && onSortChange) {
    activeChips.push({
      key: 'sort',
      label: `Sort: ${SORT_OPTION_LABELS[selectedSort]}`,
      onClear: () => onSortChange('featured'),
    });
  }

  const hasActiveFilters = activeChips.length > 0;

  return (
    <section
      aria-label="Catalogue filters"
      className="bg-[#101012] border border-white/[0.08] rounded-md p-4 sm:p-5 space-y-4"
    >
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
          onSortChange ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
        }`}
      >
        <label className="block">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA] mb-1.5">
            Category
          </span>
          <div className="relative">
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              className={`w-full min-h-[42px] pl-3 pr-9 rounded-[4px] border text-sm text-[#F5F5F7] appearance-none cursor-pointer transition-colors focus:outline-none focus:border-white/50 ${
                selectedCategory !== 'all'
                  ? 'border-white/35 bg-[#16161A]'
                  : 'border-white/12 bg-[#080808] hover:border-white/25'
              }`}
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.label}>
                  {cat.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-[#A1A1AA] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </label>

        <label className="block">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA] mb-1.5">
            Genre
          </span>
          <div className="relative">
            <select
              value={selectedGenre}
              onChange={(e) => onGenreChange(e.target.value)}
              className={`w-full min-h-[42px] pl-3 pr-9 rounded-[4px] border text-sm text-[#F5F5F7] appearance-none cursor-pointer transition-colors focus:outline-none focus:border-white/50 ${
                selectedGenre !== 'all'
                  ? 'border-white/35 bg-[#16161A]'
                  : 'border-white/12 bg-[#080808] hover:border-white/25'
              }`}
            >
              <option value="all">All genres</option>
              {genres.map((g) => (
                <option key={g.id} value={g.label}>
                  {g.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-[#A1A1AA] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </label>

        <label className="block">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA] mb-1.5">
            Language
          </span>
          <div className="relative">
            <select
              value={selectedLanguage}
              onChange={(e) => onLanguageChange(e.target.value)}
              className={`w-full min-h-[42px] pl-3 pr-9 rounded-[4px] border text-sm text-[#F5F5F7] appearance-none cursor-pointer transition-colors focus:outline-none focus:border-white/50 ${
                selectedLanguage !== 'all'
                  ? 'border-white/35 bg-[#16161A]'
                  : 'border-white/12 bg-[#080808] hover:border-white/25'
              }`}
            >
              <option value="all">All languages</option>
              {languages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-[#A1A1AA] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </label>

        {onSortChange && (
          <label className="block">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA] mb-1.5">
              Sort by
            </span>
            <div className="relative">
              <select
                value={selectedSort}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                className={`w-full min-h-[42px] pl-3 pr-9 rounded-[4px] border text-sm text-[#F5F5F7] appearance-none cursor-pointer transition-colors focus:outline-none focus:border-white/50 ${
                  selectedSort !== 'featured'
                    ? 'border-white/35 bg-[#16161A]'
                    : 'border-white/12 bg-[#080808] hover:border-white/25'
                }`}
              >
                {(Object.keys(SORT_OPTION_LABELS) as SortOption[]).map((opt) => (
                  <option key={opt} value={opt}>
                    {SORT_OPTION_LABELS[opt]}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#A1A1AA] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </label>
        )}

        <div className="flex flex-col justify-end">
          <div className="flex items-center justify-between gap-2 min-h-[42px] px-3 rounded-[4px] bg-[#080808] border border-white/10">
            <span className="text-xs sm:text-sm text-[#A1A1AA] tabular-nums">
              <strong className="text-[#F5F5F7] font-semibold">{resultCount}</strong>{' '}
              {resultCount === 1 ? 'title' : 'titles'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onReset}
                className="text-xs font-semibold text-[#F5F5F7] hover:text-white inline-flex items-center gap-1 py-1 px-2.5 rounded-[4px] bg-white/10 hover:bg-white/20 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Duration filter chips — charcoal surface, crisp white active */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5" role="group" aria-label="Filter by duration">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA] mr-1">
          Duration:
        </span>
        {DURATION_OPTIONS.map((opt) => {
          const active = selectedDuration === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => onDurationChange(opt.value)}
              className={`min-h-[36px] px-3 rounded-[4px] text-xs font-semibold transition-colors border whitespace-nowrap ${
                active
                  ? 'bg-white text-[#080808] border-white'
                  : 'bg-[#1B1B1F] text-[#E5E5E7] border-white/10 hover:bg-[#2A2A30] hover:border-white/25'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Dismissible active filter strip */}
      {hasActiveFilters && (
        <div
          aria-label="Active filters"
          className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-2"
        >
          <span className="text-[11px] font-medium text-[#71717A] mr-0.5">
            Active:
          </span>
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              aria-label={`Remove ${chip.label}`}
              className="min-h-[30px] pl-2.5 pr-2 rounded-[4px] bg-[#18181D] hover:bg-[#24242B] border border-white/15 hover:border-white/30 text-xs font-medium text-[#E5E5E7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <span className="max-w-[200px] truncate">{chip.label}</span>
              <X className="w-3.5 h-3.5 text-[#A1A1AA]" aria-hidden="true" />
            </button>
          ))}
          {activeChips.length > 1 && (
            <button
              type="button"
              onClick={onReset}
              className="text-xs font-medium text-[#A1A1AA] hover:text-white underline underline-offset-4 px-1.5 py-1 transition-colors"
            >
              Clear all
            </button>
          )}
        </div>
      )}
    </section>
  );
}
