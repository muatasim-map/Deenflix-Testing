import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Play, Plus } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { isTitlePlayableInApp } from '../lib/catalogueAdapter';
import { getLatestProgressForTitle } from '../lib/storage';
import type { RailLayout, TitleRecord } from '../types/catalogue';
import { ArtworkImage } from './ArtworkImage';

interface ContentCardProps {
  title: TitleRecord;
  layout?: RailLayout;
  /** Optional explicit subtitle (e.g. "Day 4" for 30-day Ramadan watchlist) */
  kicker?: string;
  className?: string;
}

export function ContentCard({
  title,
  layout = 'landscape',
  kicker,
  className = '',
}: ContentCardProps) {
  const navigate = useNavigate();
  const {
    activeCatalogue,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    getSecondaryArtworkVideoId,
    personal,
    isInWatchlist,
    toggleWatchlist,
  } = useCatalogue();

  const fallbackVideoId = getArtworkFallbackVideoId(title);
  const secondaryFallbackVideoId = getSecondaryArtworkVideoId(title);
  const progress = getLatestProgressForTitle(personal, title.contentId);
  const playable = isTitlePlayableInApp(
    title,
    activeCatalogue.sources,
    requireStrictApproval
  );
  const saved = isInWatchlist(title.contentId);

  const slot = layout === 'portrait' ? 'poster' : 'thumbnail';
  const artworkConfig = layout === 'portrait' ? title.artwork.poster : title.artwork.thumbnail;

  const handleQuickPlay = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(`/watch/${encodeURIComponent(title.slug)}`);
  };

  const handleToggleWatchlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWatchlist(title.contentId);
  };

  return (
    <Link
      to={`/title/${encodeURIComponent(title.slug)}`}
      aria-label={title.displayTitle}
      className={`group relative block focus-visible:rounded-md transition-transform duration-200 ease-out hover:scale-[1.04] hover:z-20 ${className}`}
    >
      <div className="relative rounded-[4px] overflow-hidden bg-[#141414] ring-1 ring-white/[0.06] group-hover:ring-white/30 group-hover:shadow-[0_14px_34px_rgba(0,0,0,0.8)] transition-all duration-200">
        <ArtworkImage
          slot={slot}
          title={title.displayTitle}
          config={artworkConfig}
          fallbackVideoId={fallbackVideoId}
          secondaryFallbackVideoId={secondaryFallbackVideoId}
          alt={title.displayTitle}
        />

        {/* Netflix-style hover vignette + quick-action controls */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 via-black/35 to-transparent opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200"
        />

        <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150">
          <div className="flex items-center gap-1.5">
            {playable && (
              <button
                type="button"
                onClick={handleQuickPlay}
                aria-label={`Play ${title.displayTitle}`}
                className="w-8 h-8 rounded-full bg-[#F5F5F7] hover:bg-white text-[#080808] flex items-center justify-center shadow-lg transition-transform active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleWatchlist}
              aria-label={
                saved
                  ? `Remove ${title.displayTitle} from My List`
                  : `Add ${title.displayTitle} to My List`
              }
              aria-pressed={saved}
              className="w-8 h-8 rounded-full bg-[#141414]/90 hover:bg-[#262626] text-[#F5F5F7] border border-white/35 flex items-center justify-center shadow-lg transition-colors"
            >
              {saved ? (
                <Check className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-full bg-[#141414]/90 text-[#F5F5F7] border border-white/35 flex items-center justify-center shadow-lg"
          >
            <ChevronDown className="w-4 h-4" />
          </span>
        </div>

        {/* Real watch progress bar only when verified progress exists */}
        {progress && progress.percentComplete > 0 && (
          <div
            className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25"
            aria-label={`Watched ${progress.percentComplete}%`}
          >
            <div
              className="h-full bg-[#E50914]"
              style={{ width: `${Math.min(100, progress.percentComplete)}%` }}
            />
          </div>
        )}
      </div>

      {/* Clean Netflix caption: title only (plus optional Ramadan Day kicker) */}
      <div className="mt-2 px-0.5">
        {kicker && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E50914] mb-0.5">
            {kicker}
          </p>
        )}

        <h3
          dir="auto"
          title={title.displayTitle}
          className="text-[13px] sm:text-sm font-medium text-[#E5E5E7] leading-snug line-clamp-1 group-hover:text-white transition-colors"
        >
          {title.displayTitle}
        </h3>
      </div>
    </Link>
  );
}
