import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { TitleRecord } from '../types/catalogue';
import { ContentCard } from './ContentCard';

interface TopTenRailProps {
  titles: TitleRecord[];
}

export function TopTenRail({ titles }: TopTenRailProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const topTitles = titles.slice(0, 10);

  if (topTitles.length === 0) return null;

  const scrollByPage = (direction: 'prev' | 'next') => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.85));
    el.scrollBy({
      left: direction === 'next' ? distance : -distance,
      behavior: 'smooth',
    });
  };

  return (
    <section
      id="top-10-deenflix"
      aria-labelledby="top-10-deenflix-heading"
      className="relative z-10 hover:z-30 focus-within:z-30 py-3.5 sm:py-4"
    >
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 mb-1">
        <h2
          id="top-10-deenflix-heading"
          className="text-base sm:text-lg md:text-[21px] font-bold tracking-tight text-[#F5F5F7]"
        >
          Top 10 on Deenflix
        </h2>
      </div>

      <div className="group/rail relative max-w-[1600px] mx-auto">
        <button
          type="button"
          onClick={() => scrollByPage('prev')}
          aria-label="Scroll Top 10 on Deenflix left"
          className="hidden md:flex absolute left-0 top-4 bottom-[140px] z-40 w-12 items-center justify-center bg-gradient-to-r from-[#080808]/95 via-[#080808]/70 to-transparent text-[#F5F5F7] opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100 hover:bg-[#080808]/80 transition-opacity duration-200"
        >
          <ChevronLeft className="w-7 h-7 drop-shadow" aria-hidden="true" />
        </button>

        <div
          ref={scrollerRef}
          className="rail-scroll flex gap-4 sm:gap-6 overflow-x-auto px-4 sm:px-6 lg:px-12 pt-4 pb-28 -mb-24 scroll-smooth snap-x snap-mandatory"
        >
          {topTitles.map((title, idx) => {
            const rank = idx + 1;
            const edgeOrigin =
              idx === 0 ? 'left' : idx === topTitles.length - 1 ? 'right' : 'center';

            return (
              <div
                key={title.contentId}
                className="shrink-0 snap-start flex items-end w-[52vw] sm:w-[34vw] md:w-[24vw] lg:w-[19vw] xl:w-[16vw] max-w-[260px] min-w-[175px]"
              >
                {/* Bold Netflix-style SVG Outlined Numeral tucked behind 2:3 poster */}
                <svg
                  viewBox={rank >= 10 ? '0 0 116 140' : '0 0 84 140'}
                  aria-hidden="true"
                  className={`h-[120px] sm:h-[145px] lg:h-[168px] w-auto shrink-0 select-none pointer-events-none mb-7 ${
                    rank >= 10 ? '-mr-5 sm:-mr-6' : '-mr-4 sm:-mr-5'
                  }`}
                >
                  <text
                    x="50%"
                    y="126"
                    textAnchor="middle"
                    fill="#080808"
                    stroke="#52525B"
                    strokeWidth="4"
                    paintOrder="stroke"
                    className="font-black tabular-nums"
                    style={{
                      fontSize: rank >= 10 ? '112px' : '132px',
                      letterSpacing: rank >= 10 ? '-0.08em' : '-0.04em',
                    }}
                  >
                    {rank}
                  </text>
                </svg>

                <div className="relative flex-1 min-w-0">
                  <ContentCard
                    title={title}
                    layout="portrait"
                    edgeOrigin={edgeOrigin}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollByPage('next')}
          aria-label="Scroll Top 10 on Deenflix right"
          className="hidden md:flex absolute right-0 top-4 bottom-[140px] z-40 w-12 items-center justify-center bg-gradient-to-l from-[#080808]/95 via-[#080808]/70 to-transparent text-[#F5F5F7] opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100 hover:bg-[#080808]/80 transition-opacity duration-200"
        >
          <ChevronRight className="w-7 h-7 drop-shadow" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
