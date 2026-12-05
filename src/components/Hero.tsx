import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Info, Play, Plus } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { isTitlePlayableInApp } from '../lib/catalogueAdapter';
import { getTitleDurationLabel } from '../lib/search';
import type { TitleRecord } from '../types/catalogue';
import { ArtworkImage } from './ArtworkImage';

interface HeroProps {
  titles: TitleRecord[];
  customHeadline?: string;
  customSynopsis?: string;
}

export function Hero({ titles, customHeadline, customSynopsis }: HeroProps) {
  const {
    activeCatalogue,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    getSecondaryArtworkVideoId,
    isInWatchlist,
    toggleWatchlist,
  } = useCatalogue();

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeIndex = titles.length > 0 ? activeIndex % titles.length : 0;
  const title = titles[safeIndex];

  useEffect(() => {
    setActiveIndex(0);
  }, [titles]);

  useEffect(() => {
    if (titles.length <= 1 || paused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % titles.length);
    }, 8500);
    return () => window.clearInterval(timer);
  }, [titles.length, paused]);

  if (!title) return null;

  const fallbackVideoId = getArtworkFallbackVideoId(title);
  const secondaryFallbackVideoId = getSecondaryArtworkVideoId(title);
  const canPlay = isTitlePlayableInApp(
    title,
    activeCatalogue.sources,
    requireStrictApproval
  );
  const saved = isInWatchlist(title.contentId);

  const isPrimarySlide = safeIndex === 0;
  const headline = (isPrimarySlide ? customHeadline?.trim() : '') || title.displayTitle;
  const synopsis = (isPrimarySlide ? customSynopsis?.trim() : '') || title.synopsis;

  // Factual category kicker styled cleanly like Netflix's "N SERIES / FILM" lockup
  const formatTag =
    title.browseCategory === 'Movies & Short Films'
      ? 'FILM'
      : title.browseCategory === 'Documentaries'
      ? 'DOCUMENTARY'
      : title.browseCategory === 'Anime & Animation'
      ? 'ANIME'
      : title.browseCategory === 'Podcasts & Specials'
      ? 'SPECIAL'
      : 'SERIES';

  const detailBits: string[] = [];
  if (title.genres.length > 0) {
    detailBits.push(...title.genres.slice(0, 3));
  }
  if (title.durationMinutes && title.durationMinutes > 0) {
    detailBits.push(getTitleDurationLabel(title.durationMinutes));
  }

  const edgeLanguageTag =
    title.languageRecorded && title.languageRecorded !== 'Unknown'
      ? title.languageRecorded
      : title.browseCategory;

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + titles.length) % titles.length);
  };
  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % titles.length);
  };

  return (
    <section
      aria-label={`Featured title: ${headline}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="group/hero relative -mt-14 md:-mt-16 pt-14 md:pt-16 w-full min-h-[520px] h-[72vh] sm:h-[78vh] max-h-[780px] overflow-hidden bg-[#080808]"
    >
      {/* Full-bleed static cinema artwork with smooth opacity crossfade (zero autoplay video) */}
      <div className="absolute inset-0">
        {titles.map((slide, idx) => {
          const isActive = idx === safeIndex;
          const slideFallback = getArtworkFallbackVideoId(slide);
          const slideSecondary = getSecondaryArtworkVideoId(slide);
          const isAdjacent =
            idx === (safeIndex + 1) % titles.length ||
            idx === (safeIndex - 1 + titles.length) % titles.length;

          return (
            <div
              key={slide.contentId}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                isActive ? 'opacity-100 z-[1]' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              <ArtworkImage
                slot="backdrop"
                title={slide.displayTitle}
                subtitle={slide.browseCategory}
                config={slide.artwork.backdrop}
                fallbackVideoId={slideFallback}
                secondaryFallbackVideoId={slideSecondary}
                priority={isActive || isAdjacent}
                aspectClass="w-full h-full"
                className="w-full h-full"
                alt={isActive ? `${slide.displayTitle} backdrop` : ''}
              />
            </div>
          );
        })}

        {/* Netflix-style layered cinema vignettes: clear artwork center-right, rich bottom dissolve & left scrim */}
        <div
          aria-hidden="true"
          className="relative z-[2] w-full h-full pointer-events-none"
        >
          <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/75 via-transparent to-[#080808]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080808] via-[#080808]/55 via-30% to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080808] via-[#080808]/70 via-40% to-transparent" />
        </div>
      </div>

      {/* Subtle Netflix billboard carousel edge arrows when multiple featured slides exist */}
      {titles.length > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous featured title"
            className="hidden md:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 w-10 h-14 items-center justify-center rounded-[4px] text-white/75 hover:text-white hover:bg-black/45 opacity-0 group-hover/hero:opacity-100 focus-visible:opacity-100 transition-opacity"
          >
            <ChevronLeft className="w-7 h-7" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next featured title"
            className="hidden md:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 w-10 h-14 items-center justify-center rounded-[4px] text-white/75 hover:text-white hover:bg-black/45 opacity-0 group-hover/hero:opacity-100 focus-visible:opacity-100 transition-opacity"
          >
            <ChevronRight className="w-7 h-7" aria-hidden="true" />
          </button>
        </>
      )}

      {/* Left-aligned Netflix billboard foreground */}
      <div className="relative z-10 h-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 flex flex-col justify-end pb-16 sm:pb-24 lg:pb-28">
        <div className="max-w-2xl space-y-3 sm:space-y-4">
          {/* Iconic crisp crimson monogram + tracked format label */}
          <div className="flex items-center gap-2">
            <span className="text-base sm:text-lg font-black text-[#E50914] tracking-tighter leading-none">
              D
            </span>
            <span className="text-[11px] sm:text-xs font-bold tracking-[0.26em] text-[#D4D4D8] uppercase">
              {formatTag}
            </span>
          </div>

          <h1
            dir="auto"
            className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.06] text-balance drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]"
          >
            {headline}
          </h1>

          {detailBits.length > 0 && (
            <p className="text-xs sm:text-sm font-medium text-[#E5E5E7]/90 tabular-nums">
              {detailBits.join(' · ')}
            </p>
          )}

          {synopsis && (
            <p
              dir="auto"
              className="text-sm sm:text-base text-[#E5E5E7]/90 leading-relaxed line-clamp-2 max-w-xl drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)]"
            >
              {synopsis}
            </p>
          )}

          {/* Classic Netflix billboard action row */}
          <div className="pt-1.5 flex flex-wrap items-center gap-2.5 sm:gap-3">
            {canPlay && (
              <Link
                to={`/watch/${encodeURIComponent(title.slug)}`}
                className="h-11 sm:h-12 px-6 sm:px-8 rounded-[4px] bg-white hover:bg-white/85 text-[#080808] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors shadow-lg whitespace-nowrap"
              >
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                <span>Play</span>
              </Link>
            )}

            <Link
              to={`/title/${encodeURIComponent(title.slug)}`}
              className={`h-11 sm:h-12 px-5 sm:px-7 rounded-[4px] font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                canPlay
                  ? 'bg-[#6D6D6E]/70 hover:bg-[#6D6D6E]/50 text-white backdrop-blur-sm'
                  : 'bg-white hover:bg-white/85 text-[#080808] font-bold shadow-lg'
              }`}
            >
              <Info className="w-5 h-5" aria-hidden="true" />
              <span>More Info</span>
            </Link>

            <button
              type="button"
              onClick={() => toggleWatchlist(title.contentId)}
              aria-label={saved ? 'Remove from My List' : 'Add to My List'}
              aria-pressed={saved}
              title={saved ? 'In My List' : 'Add to My List'}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/45 hover:bg-black/70 text-white border border-white/50 hover:border-white inline-flex items-center justify-center transition-colors shrink-0"
            >
              {saved ? (
                <Check className="w-5 h-5 text-[#E50914]" aria-hidden="true" />
              ) : (
                <Plus className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Right-aligned Netflix edge language tag + animated slide progress indicators */}
      <div className="absolute right-0 bottom-20 sm:bottom-24 lg:bottom-28 z-20 flex flex-col items-end gap-3">
        {titles.length > 1 && (
          <div className="flex items-center gap-1.5 pr-4 sm:pr-6 lg:pr-12" role="tablist" aria-label="Featured slides">
            {titles.map((slide, idx) => {
              const active = idx === safeIndex;
              return (
                <button
                  key={slide.contentId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Show ${slide.displayTitle}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`relative h-[2.5px] rounded-full overflow-hidden transition-all ${
                    active ? 'w-8 bg-white/30' : 'w-3.5 bg-white/30 hover:bg-white/60'
                  }`}
                >
                  {active && (
                    <span
                      key={safeIndex}
                      style={{ animationPlayState: paused ? 'paused' : 'running' }}
                      className="hero-slide-progress absolute inset-0 bg-white rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="bg-black/60 backdrop-blur-md border border-r-0 border-white/15 rounded-l-[4px] pl-3.5 pr-5 sm:pr-8 py-1.5 text-xs sm:text-sm font-medium text-[#E5E5E7] select-none">
          {edgeLanguageTag}
        </div>
      </div>
    </section>
  );
}
