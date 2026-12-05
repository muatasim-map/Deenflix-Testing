import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { RailLayout, TitleRecord } from '../types/catalogue';
import { ContentCard } from './ContentCard';

interface ContentRailProps {
  id?: string;
  heading: string;
  subtitle?: string;
  titles: TitleRecord[];
  layout?: RailLayout;
  exploreHref?: string;
  kickersByContentId?: Record<string, string>;
}

export function ContentRail({
  id,
  heading,
  subtitle,
  titles,
  layout = 'landscape',
  exploreHref,
  kickersByContentId,
}: ContentRailProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  if (titles.length === 0) return null;

  const scrollByPage = (direction: 'prev' | 'next') => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.85));
    el.scrollBy({
      left: direction === 'next' ? distance : -distance,
      behavior: 'smooth',
    });
  };

  // Netflix-proportioned responsive card widths
  const cardWidthClass =
    layout === 'portrait'
      ? 'w-[42vw] sm:w-[27vw] md:w-[20vw] lg:w-[16vw] xl:w-[14vw] max-w-[215px] min-w-[140px]'
      : 'w-[64vw] sm:w-[42vw] md:w-[29vw] lg:w-[22.5vw] xl:w-[18.5vw] max-w-[295px] min-w-[205px]';

  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-heading` : undefined}
      className="relative z-10 hover:z-30 focus-within:z-30 py-3.5 sm:py-4"
    >
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 mb-1">
        <div className="flex items-baseline gap-2.5 flex-wrap">
          {exploreHref ? (
            <Link
              to={exploreHref}
              className="group/heading inline-flex items-center gap-1.5"
            >
              <h2
                id={id ? `${id}-heading` : undefined}
                className="text-base sm:text-lg md:text-[21px] font-bold tracking-tight text-[#F5F5F7] group-hover/heading:text-white transition-colors"
              >
                {heading}
              </h2>
              <span className="inline-flex items-center text-xs font-semibold text-[#A1A1AA] group-hover/heading:text-[#F5F5F7] opacity-80 group-hover/heading:opacity-100 transition-all">
                <span className="hidden sm:inline max-w-0 overflow-hidden group-hover/heading:max-w-[84px] group-hover/heading:ml-1 transition-all duration-200 whitespace-nowrap">
                  Explore all
                </span>
                <ChevronRight className="w-4 h-4 text-[#E50914] shrink-0" aria-hidden="true" />
              </span>
            </Link>
          ) : (
            <h2
              id={id ? `${id}-heading` : undefined}
              className="text-base sm:text-lg md:text-[21px] font-bold tracking-tight text-[#F5F5F7]"
            >
              {heading}
            </h2>
          )}
        </div>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#A1A1AA] mt-0.5">{subtitle}</p>
        )}
      </div>

      {/* Netflix-style horizontal rail with hover clearance for attached preview drawers */}
      <div className="group/rail relative max-w-[1600px] mx-auto">
        <button
          type="button"
          onClick={() => scrollByPage('prev')}
          aria-label={`Scroll ${heading} left`}
          className="hidden md:flex absolute left-0 top-4 bottom-[140px] z-40 w-12 items-center justify-center bg-gradient-to-r from-[#080808]/95 via-[#080808]/70 to-transparent text-[#F5F5F7] opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100 hover:bg-[#080808]/80 transition-opacity duration-200"
        >
          <ChevronLeft className="w-7 h-7 drop-shadow" aria-hidden="true" />
        </button>

        <div
          ref={scrollerRef}
          className="rail-scroll flex gap-2.5 sm:gap-3 overflow-x-auto px-4 sm:px-6 lg:px-12 pt-4 pb-28 -mb-24 scroll-smooth snap-x snap-mandatory"
        >
          {titles.map((title, idx) => (
            <div key={title.contentId} className={`shrink-0 snap-start ${cardWidthClass}`}>
              <ContentCard
                title={title}
                layout={layout}
                kicker={kickersByContentId?.[title.contentId]}
                edgeOrigin={
                  idx === 0 ? 'left' : idx === titles.length - 1 ? 'right' : 'center'
                }
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => scrollByPage('next')}
          aria-label={`Scroll ${heading} right`}
          className="hidden md:flex absolute right-0 top-4 bottom-[140px] z-40 w-12 items-center justify-center bg-gradient-to-l from-[#080808]/95 via-[#080808]/70 to-transparent text-[#F5F5F7] opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100 hover:bg-[#080808]/80 transition-opacity duration-200"
        >
          <ChevronRight className="w-7 h-7 drop-shadow" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
