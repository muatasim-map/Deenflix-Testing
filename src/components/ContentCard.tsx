import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Play, Plus, Volume2, VolumeX } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { useTitlePreview } from '../context/TitlePreviewContext';
import {
  getPlayableEpisodesForTitle,
  getPlayableSourcesForTitle,
  isTitlePlayableInApp,
} from '../lib/catalogueAdapter';
import { getTitleDurationLabel } from '../lib/search';
import { getLatestProgressForTitle } from '../lib/storage';
import type { RailLayout, TitleRecord } from '../types/catalogue';
import { AmbientVideoPreview } from './AmbientVideoPreview';
import { ArtworkImage } from './ArtworkImage';

interface ContentCardProps {
  title: TitleRecord;
  layout?: RailLayout;
  /** Optional explicit subtitle (e.g. "Day 4" for 30-day Ramadan watchlist) */
  kicker?: string;
  /** Edge-aware scale origin so outer cards inside horizontal rails expand cleanly inward */
  edgeOrigin?: 'left' | 'center' | 'right';
  className?: string;
}

const CARD_HOVER_VIDEO_DELAY_MS = 750;

export function ContentCard({
  title,
  layout = 'landscape',
  kicker,
  edgeOrigin = 'center',
  className = '',
}: ContentCardProps) {
  const navigate = useNavigate();
  const {
    previewTitleId,
    openPreview,
    activeAmbientKey,
    claimAmbientPreview,
    releaseAmbientPreview,
  } = useTitlePreview();
  const {
    activeCatalogue,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    getSecondaryArtworkVideoId,
    sessionUnavailableVideos,
    markVideoUnavailableForSession,
    personal,
    isInWatchlist,
    toggleWatchlist,
  } = useCatalogue();

  const [cardPreviewIntent, setCardPreviewIntent] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [previewFailed, setPreviewFailed] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);

  const cardKey = `card:${title.contentId}`;
  const fallbackVideoId = getArtworkFallbackVideoId(title);
  const secondaryFallbackVideoId = getSecondaryArtworkVideoId(title);
  const progress = getLatestProgressForTitle(personal, title.contentId);
  const playable = isTitlePlayableInApp(
    title,
    activeCatalogue.sources,
    requireStrictApproval
  );
  const saved = isInWatchlist(title.contentId);

  const playableSources = useMemo(
    () => getPlayableSourcesForTitle(title, activeCatalogue.sources, requireStrictApproval),
    [title, activeCatalogue.sources, requireStrictApproval]
  );
  const playableEpisodes = useMemo(
    () => getPlayableEpisodesForTitle(title, requireStrictApproval),
    [title, requireStrictApproval]
  );

  const candidatePreviewId =
    playableSources[0]?.videoId ||
    playableEpisodes[0]?.videoId ||
    (!requireStrictApproval ? fallbackVideoId : null) ||
    null;

  const previewVideoId =
    playable && candidatePreviewId && !sessionUnavailableVideos.has(candidatePreviewId)
      ? candidatePreviewId
      : null;

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearHoverTimer();
      releaseAmbientPreview(cardKey);
    };
  }, [clearHoverTimer, releaseAmbientPreview, cardKey]);

  const slot = layout === 'portrait' ? 'poster' : 'thumbnail';
  const artworkConfig = layout === 'portrait' ? title.artwork.poster : title.artwork.thumbnail;

  const metaItems: string[] = [title.browseCategory];
  if (title.durationMinutes && title.durationMinutes > 0) {
    metaItems.push(getTitleDurationLabel(title.durationMinutes));
  }
  if (title.genres.length > 0) {
    metaItems.push(title.genres[0]);
  }
  const metaLine = metaItems.slice(0, 3).join(' · ');

  const originClass =
    edgeOrigin === 'left'
      ? 'md:origin-left'
      : edgeOrigin === 'right'
      ? 'md:origin-right'
      : 'md:origin-center';

  const isCardVideoActive = Boolean(
    previewVideoId &&
      cardPreviewIntent &&
      activeAmbientKey === cardKey &&
      previewTitleId === null &&
      !previewFailed
  );

  const handleMouseEnter = () => {
    if (!previewVideoId || previewFailed || previewTitleId !== null) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;

    clearHoverTimer();
    hoverTimerRef.current = window.setTimeout(() => {
      claimAmbientPreview(cardKey);
      setCardPreviewIntent(true);
    }, CARD_HOVER_VIDEO_DELAY_MS);
  };

  const handleMouseLeave = () => {
    clearHoverTimer();
    setCardPreviewIntent(false);
    setIsVideoPlaying(false);
    setMuted(true);
    releaseAmbientPreview(cardKey);
  };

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

  const handleOpenPreview = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    openPreview(title.contentId);
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMuted((prev) => !prev);
  };

  return (
    <Link
      to={`/title/${encodeURIComponent(title.slug)}`}
      aria-label={title.displayTitle}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`group relative block rounded-[6px] focus-visible:rounded-[6px] ${originClass} transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] md:hover:delay-100 md:hover:scale-[1.09] md:focus-within:scale-[1.09] hover:z-30 focus-within:z-30 ${className}`}
    >
      {/* Wrapper keeping hover drawer flush against the bottom of the thumbnail */}
      <div className="relative">
        <div className="relative rounded-[4px] md:group-hover:rounded-t-[6px] md:group-hover:rounded-b-none overflow-hidden bg-[#141414] ring-1 ring-white/[0.08] md:group-hover:ring-white/20 md:group-hover:shadow-[0_18px_40px_rgba(0,0,0,0.88)] transition-all duration-200 md:group-hover:delay-100">
          <ArtworkImage
            slot={slot}
            title={title.displayTitle}
            config={artworkConfig}
            fallbackVideoId={fallbackVideoId}
            secondaryFallbackVideoId={secondaryFallbackVideoId}
            alt={title.displayTitle}
          />

          {previewVideoId && isCardVideoActive && (
            <AmbientVideoPreview
              videoId={previewVideoId}
              active={isCardVideoActive}
              muted={muted}
              onPlayingChange={setIsVideoPlaying}
              onUnavailable={(id) => {
                setPreviewFailed(true);
                markVideoUnavailableForSession(id);
              }}
            />
          )}

          {/* Subtle resting edge depth (keeps thumbnail artwork completely unobstructed!) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent opacity-60 group-hover:opacity-20 transition-opacity duration-200"
          />

          {/* Compact Mute / Unmute toggle when card preview video is playing */}
          {isCardVideoActive && isVideoPlaying && (
            <button
              type="button"
              onClick={handleToggleMute}
              aria-pressed={!muted}
              aria-label={muted ? `Unmute preview for ${title.displayTitle}` : `Mute preview for ${title.displayTitle}`}
              title={muted ? 'Unmute' : 'Mute'}
              className="hidden md:flex absolute top-2 right-2 z-20 w-7 h-7 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/40 hover:border-white items-center justify-center shadow-md transition-colors"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}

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

        {/* Netflix-style attached hover preview drawer (desktop hover / keyboard focus only, zero layout shift) */}
        <div
          className="hidden md:block pointer-events-none md:group-hover:pointer-events-auto md:group-focus-within:pointer-events-auto absolute left-0 right-0 top-full z-30 rounded-b-[6px] bg-[#181818] ring-1 ring-white/20 border-t border-white/[0.06] px-3 pt-2.5 pb-3 shadow-[0_20px_44px_rgba(0,0,0,0.95)] opacity-0 translate-y-1 md:group-hover:opacity-100 md:group-hover:translate-y-0 md:group-hover:delay-100 md:group-focus-within:opacity-100 md:group-focus-within:translate-y-0 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {playable && (
                <button
                  type="button"
                  onClick={handleQuickPlay}
                  aria-label={`Play ${title.displayTitle}`}
                  title="Play"
                  className="w-8 h-8 rounded-full bg-white hover:bg-[#E5E5E7] text-[#080808] flex items-center justify-center shadow-md transition-transform active:scale-95"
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
                title={saved ? 'In My List' : 'Add to My List'}
                className="w-8 h-8 rounded-full bg-[#242428] hover:bg-[#323238] text-[#F5F5F7] border border-white/35 hover:border-white flex items-center justify-center transition-colors"
              >
                {saved ? (
                  <Check className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
                ) : (
                  <Plus className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenPreview}
              aria-label={`More info for ${title.displayTitle}`}
              title="More Info"
              className="w-8 h-8 rounded-full bg-[#242428] hover:bg-[#323238] text-[#F5F5F7] border border-white/35 hover:border-white flex items-center justify-center transition-colors"
            >
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-2 space-y-0.5">
            {kicker && (
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#E50914]">
                {kicker}
              </p>
            )}
            <p
              dir="auto"
              className="text-[13px] font-semibold text-white leading-snug line-clamp-1"
            >
              {title.displayTitle}
            </p>
            <p className="text-[11px] text-[#A1A1AA] line-clamp-1 tabular-nums">
              {metaLine}
            </p>
          </div>
        </div>
      </div>

      {/* Resting caption below thumbnail (fades out cleanly on desktop hover when drawer opens) */}
      <div className="mt-2 px-0.5 md:group-hover:opacity-0 md:group-hover:delay-100 md:group-focus-within:opacity-0 transition-opacity duration-150">
        {kicker && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E50914] mb-0.5">
            {kicker}
          </p>
        )}

        <h3
          dir="auto"
          title={title.displayTitle}
          className="text-[13px] sm:text-sm font-medium text-[#E5E5E7] leading-snug line-clamp-1"
        >
          {title.displayTitle}
        </h3>
      </div>
    </Link>
  );
}
