import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ExternalLink,
  Lock,
  Play,
  Share2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { useTitlePreview } from '../context/TitlePreviewContext';
import {
  getPlayableEpisodesForTitle,
  getPlayableSourcesForTitle,
  getRelatedTitles,
} from '../lib/catalogueAdapter';
import { getTitleDurationLabel } from '../lib/search';
import { formatTimestamp, getLatestProgressForTitle } from '../lib/storage';
import { ArtworkImage } from './ArtworkImage';

export function TitlePreviewModal() {
  const { previewTitleId, openPreview, closePreview } = useTitlePreview();
  const {
    activeCatalogue,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    getSecondaryArtworkVideoId,
    isInWatchlist,
    toggleWatchlist,
    personal,
  } = useCatalogue();

  const location = useLocation();
  const navigate = useNavigate();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  // Automatically close preview modal when navigating to another route
  useEffect(() => {
    closePreview();
  }, [location.pathname, location.search, closePreview]);

  const title = useMemo(
    () =>
      previewTitleId
        ? activeCatalogue.titles.find((t) => t.contentId === previewTitleId) ?? null
        : null,
    [activeCatalogue.titles, previewTitleId]
  );

  // Lock background page scroll, handle Escape key, and focus close button when modal opens
  useEffect(() => {
    if (!title) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePreview();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 20);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [title, closePreview]);

  // Reset source choice & scroll modal to top when swapping titles inside modal
  useEffect(() => {
    setSelectedSourceId('');
    setShareFeedback(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [previewTitleId]);

  const titleSources = useMemo(() => {
    if (!title) return [];
    return activeCatalogue.sources.filter((s) => s.contentId === title.contentId);
  }, [activeCatalogue.sources, title]);

  const playableSources = useMemo(() => {
    if (!title) return [];
    return getPlayableSourcesForTitle(
      title,
      activeCatalogue.sources,
      requireStrictApproval
    );
  }, [activeCatalogue.sources, title, requireStrictApproval]);

  const playableEpisodes = useMemo(() => {
    if (!title) return [];
    return getPlayableEpisodesForTitle(title, requireStrictApproval);
  }, [title, requireStrictApproval]);

  const activeSource = useMemo(() => {
    const pool = playableSources.length > 0 ? playableSources : titleSources;
    if (pool.length === 0) return null;
    return pool.find((s) => s.sourceId === selectedSourceId) ?? pool[0];
  }, [playableSources, titleSources, selectedSourceId]);

  const relatedTitles = useMemo(() => {
    if (!title) return [];
    return getRelatedTitles(title, activeCatalogue.titles, 6);
  }, [title, activeCatalogue.titles]);

  if (!title) return null;

  const saved = isInWatchlist(title.contentId);
  const progress = getLatestProgressForTitle(personal, title.contentId);
  const fallbackVideoId = getArtworkFallbackVideoId(title, activeSource?.videoId);
  const secondaryFallbackVideoId = getSecondaryArtworkVideoId(title);
  const canPlay = playableSources.length > 0 || playableEpisodes.length > 0;

  const watchHref =
    playableSources.length > 0
      ? `/watch/${encodeURIComponent(title.slug)}?source=${encodeURIComponent(
          activeSource && playableSources.some((s) => s.sourceId === activeSource.sourceId)
            ? activeSource.sourceId
            : playableSources[0].sourceId
        )}`
      : playableEpisodes.length > 0
      ? `/watch/${encodeURIComponent(title.slug)}?ep=${encodeURIComponent(
          playableEpisodes[0].episodeId
        )}`
      : '';

  const detailsHref = `/title/${encodeURIComponent(title.slug)}`;

  const metaParts = [title.browseCategory, title.format, title.productionStyle].filter(Boolean);
  if (title.durationMinutes && title.durationMinutes > 0) {
    metaParts.push(getTitleDurationLabel(title.durationMinutes));
  }

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${detailsHref}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${title.displayTitle} · Deenflix`,
          url: shareUrl,
        });
        setShareFeedback('Shared');
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback('Link copied');
      }
    } catch {
      // Ignore cancelled share sheets
    }
    window.setTimeout(() => setShareFeedback(null), 2200);
  };

  return (
    <div
      ref={scrollContainerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closePreview();
        }
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm px-3 sm:px-6 py-6 sm:py-10 flex justify-center items-start"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[880px] rounded-[6px] bg-[#141416] border border-white/[0.12] shadow-[0_28px_80px_rgba(0,0,0,0.95)] overflow-hidden my-auto"
      >
        {/* Close Button */}
        <button
          ref={closeBtnRef}
          type="button"
          onClick={closePreview}
          aria-label="Close preview"
          className="absolute top-3.5 right-3.5 z-30 w-9 h-9 rounded-full bg-[#141416]/90 hover:bg-[#26262C] border border-white/25 text-white flex items-center justify-center transition-colors shadow-lg"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Widescreen Backdrop Hero */}
        <div className="relative w-full aspect-video max-h-[420px] bg-[#080808] overflow-hidden">
          <ArtworkImage
            key={title.contentId}
            slot="backdrop"
            title={title.displayTitle}
            subtitle={title.browseCategory}
            config={title.artwork.backdrop}
            fallbackVideoId={fallbackVideoId}
            secondaryFallbackVideoId={secondaryFallbackVideoId}
            priority
            aspectClass="w-full h-full"
            className="w-full h-full"
            alt={`${title.displayTitle} backdrop`}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#141416] via-[#141416]/45 to-transparent"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#141416]/90 via-[#141416]/35 to-transparent"
          />

          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 flex flex-col justify-end space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#D4D4D8]">
              <span className="text-[#E50914] font-black tracking-tighter text-base leading-none">
                D
              </span>
              <span className="tabular-nums">{metaParts.join(' · ')}</span>
            </div>

            <h2
              id="preview-modal-title"
              dir="auto"
              className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-[1.08] text-balance drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
            >
              {title.displayTitle}
            </h2>

            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              {canPlay ? (
                <button
                  type="button"
                  onClick={() => {
                    closePreview();
                    navigate(watchHref);
                  }}
                  className="min-h-[42px] px-6 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] font-bold text-sm inline-flex items-center gap-2 transition-colors shadow-lg whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>
                    {progress && !progress.completed && progress.positionSeconds > 0
                      ? `Resume (${formatTimestamp(progress.positionSeconds)})`
                      : 'Play'}
                  </span>
                </button>
              ) : activeSource?.youtubeUrl &&
                title.editorialStatus !== 'On hold' &&
                (activeSource.referenceType === 'Playlist' ||
                  activeSource.referenceType === 'Channel') ? (
                <a
                  href={activeSource.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] font-bold text-sm inline-flex items-center gap-2 transition-colors shadow-lg whitespace-nowrap"
                >
                  <span>Open {activeSource.referenceType}</span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="min-h-[42px] px-5 rounded-[4px] bg-[#26262B] text-[#A1A1AA] font-semibold text-sm inline-flex items-center gap-2 cursor-not-allowed whitespace-nowrap"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {title.editorialStatus === 'On hold'
                      ? 'Currently On Hold'
                      : 'Video Coming Soon'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => toggleWatchlist(title.contentId)}
                aria-pressed={saved}
                aria-label={saved ? 'Remove from My List' : 'Add to My List'}
                title={saved ? 'In My List' : 'Add to My List'}
                className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                  saved
                    ? 'border-white bg-white/15 text-white'
                    : 'border-white/35 bg-[#18181C]/80 hover:border-white hover:bg-white/15 text-[#F5F5F7]'
                }`}
              >
                {saved ? (
                  <Check className="w-4 h-4 text-[#E50914]" aria-hidden="true" />
                ) : (
                  <Bookmark className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share title"
                title="Share"
                className="w-10 h-10 rounded-full border border-white/35 bg-[#18181C]/80 hover:border-white hover:bg-white/15 text-[#F5F5F7] flex items-center justify-center transition-colors shrink-0"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </button>

              <Link
                to={detailsHref}
                onClick={closePreview}
                className="ml-auto min-h-[38px] px-3.5 rounded-[4px] bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs sm:text-[13px] font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <span>Full Details</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {shareFeedback && (
              <p className="text-xs font-medium text-[#D4D4D8]">{shareFeedback}</p>
            )}
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-8 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8">
            {/* Left: Synopsis & Metadata */}
            <div className="md:col-span-7 space-y-5">
              {title.synopsis ? (
                <p dir="auto" className="text-sm sm:text-[15px] text-[#E5E5E7]/90 leading-relaxed">
                  {title.synopsis}
                </p>
              ) : (
                <p className="text-sm text-[#A1A1AA]">
                  Curated under {title.browseCategory}. Open Full Details to inspect complete sources and advisories.
                </p>
              )}

              {(playableSources.length > 1 || titleSources.length > 1) && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#A1A1AA]">Language Variants</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(playableSources.length > 0 ? playableSources : titleSources).map((src) => {
                      const active = activeSource?.sourceId === src.sourceId;
                      return (
                        <button
                          key={src.sourceId}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedSourceId(src.sourceId)}
                          className={`min-h-[34px] px-3 rounded-[4px] text-xs font-medium border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#F5F5F7] text-[#080808] border-[#F5F5F7] font-semibold'
                              : 'bg-[#1B1B1F] text-[#E5E5E7] border-white/12 hover:bg-[#25252B]'
                          }`}
                        >
                          {src.variantLabel || src.audioLanguage}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <dl className="pt-3 border-t border-white/[0.08] grid grid-cols-2 gap-4 text-xs sm:text-sm">
                {title.providerName && (
                  <div>
                    <dt className="text-xs text-[#71717A]">Presenter</dt>
                    <dd className="mt-0.5 text-[#F5F5F7] font-medium">{title.providerName}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-[#71717A]">Audio</dt>
                  <dd className="mt-0.5 text-[#F5F5F7] font-medium">
                    {title.audioLanguages.join(', ') || 'Unknown'}
                  </dd>
                </div>
                {title.genres.length > 0 && (
                  <div className="col-span-2">
                    <dt className="text-xs text-[#71717A]">Genres</dt>
                    <dd className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                      {title.genres.map((g) => (
                        <Link
                          key={g}
                          to={`/explore?genre=${encodeURIComponent(g)}`}
                          onClick={closePreview}
                          className="text-xs sm:text-sm text-[#E5E5E7] underline decoration-white/25 underline-offset-4 hover:text-white"
                        >
                          {g}
                        </Link>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Right: Religious Content Advisories */}
            <div className="md:col-span-5">
              <div className="rounded-[4px] bg-[#101012] border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#A1A1AA]" aria-hidden="true" />
                  <h3 className="text-xs font-semibold text-[#F5F5F7]">
                    Religious Content Advisories
                  </h3>
                </div>
                <dl className="divide-y divide-white/[0.06] text-xs">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#A1A1AA]">Music</dt>
                    <dd className="font-medium text-[#F5F5F7]">{title.advisories.music}</dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#A1A1AA]">Prophet Depiction</dt>
                    <dd className="font-medium text-[#F5F5F7]">
                      {title.advisories.prophetDepiction}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#A1A1AA]">Sahabah Depiction</dt>
                    <dd className="font-medium text-[#F5F5F7]">
                      {title.advisories.sahabahDepiction}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-[#A1A1AA]">Maturity</dt>
                    <dd className="font-medium text-[#F5F5F7]">
                      {title.advisories.contentMaturity}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>

          {/* More Like This (In-Modal Swap) */}
          {relatedTitles.length > 0 && (
            <div className="pt-6 border-t border-white/[0.08] space-y-3">
              <h3 className="text-sm sm:text-base font-bold text-[#F5F5F7]">More Like This</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {relatedTitles.map((rel) => {
                  const relFallback = getArtworkFallbackVideoId(rel);
                  const relSecondary = getSecondaryArtworkVideoId(rel);
                  return (
                    <button
                      key={rel.contentId}
                      type="button"
                      onClick={() => openPreview(rel.contentId)}
                      className="group text-left rounded-[4px] bg-[#18181C] hover:bg-[#202026] border border-white/[0.08] hover:border-white/25 overflow-hidden transition-colors"
                    >
                      <ArtworkImage
                        slot="thumbnail"
                        title={rel.displayTitle}
                        config={rel.artwork.thumbnail}
                        fallbackVideoId={relFallback}
                        secondaryFallbackVideoId={relSecondary}
                        alt={rel.displayTitle}
                      />
                      <div className="p-2.5 space-y-0.5">
                        <p
                          dir="auto"
                          className="text-xs sm:text-[13px] font-semibold text-[#F5F5F7] group-hover:text-white line-clamp-1"
                        >
                          {rel.displayTitle}
                        </p>
                        <p className="text-[11px] text-[#A1A1AA] line-clamp-1 tabular-nums">
                          {rel.browseCategory}
                          {rel.durationMinutes && rel.durationMinutes > 0
                            ? ` · ${getTitleDurationLabel(rel.durationMinutes)}`
                            : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
