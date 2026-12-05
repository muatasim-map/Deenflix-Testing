import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  RotateCcw,
  Share2,
} from 'lucide-react';
import { ContentRail } from '../components/ContentRail';
import { EpisodeList } from '../components/EpisodeList';
import { YouTubePlayer } from '../components/YouTubePlayer';
import { useCatalogue } from '../context/CatalogueContext';
import {
  extractContentIdFromRouteParam,
  getPlayableEpisodesForTitle,
  getPlayableSourcesForTitle,
  getRelatedTitles,
} from '../lib/catalogueAdapter';
import { usePageMeta } from '../lib/seo';
import { getResumePositionForVideo } from '../lib/storage';
import type { EpisodeRecord } from '../types/catalogue';

export function WatchPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const {
    activeCatalogue,
    requireStrictApproval,
    personal,
    saveProgress,
    restartProgress,
    isInWatchlist,
    toggleWatchlist,
    sessionUnavailableVideos,
    markVideoUnavailableForSession,
  } = useCatalogue();

  const [cinemaMode, setCinemaMode] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const contentId = extractContentIdFromRouteParam(slug);
  const title = useMemo(
    () =>
      activeCatalogue.titles.find(
        (t) =>
          t.contentId.toUpperCase() === contentId ||
          t.slug.toLowerCase() === (slug ?? '').toLowerCase()
      ),
    [activeCatalogue.titles, contentId, slug]
  );

  const playableSources = useMemo(() => {
    if (!title) return [];
    return getPlayableSourcesForTitle(
      title,
      activeCatalogue.sources,
      requireStrictApproval
    );
  }, [title, activeCatalogue.sources, requireStrictApproval]);

  const playableEpisodes = useMemo(() => {
    if (!title) return [];
    return getPlayableEpisodesForTitle(title, requireStrictApproval);
  }, [title, requireStrictApproval]);

  const requestedEpId = searchParams.get('ep');
  const requestedSourceId = searchParams.get('source');

  const activeEpisode: EpisodeRecord | null = useMemo(() => {
    if (playableEpisodes.length === 0) return null;
    if (requestedEpId) {
      return playableEpisodes.find((e) => e.episodeId === requestedEpId) ?? playableEpisodes[0];
    }
    if (playableSources.length === 0) {
      return playableEpisodes[0];
    }
    return null;
  }, [playableEpisodes, playableSources.length, requestedEpId]);

  const activeSource = useMemo(() => {
    if (activeEpisode) return null;
    if (playableSources.length === 0) return null;
    if (requestedSourceId) {
      return (
        playableSources.find((s) => s.sourceId === requestedSourceId) ??
        playableSources[0]
      );
    }
    return playableSources[0];
  }, [activeEpisode, playableSources, requestedSourceId]);

  const activeVideoId = activeEpisode?.videoId ?? activeSource?.videoId ?? '';
  const activeEpisodeIndex = activeEpisode
    ? playableEpisodes.findIndex((e) => e.episodeId === activeEpisode.episodeId)
    : -1;
  const prevEpisode =
    activeEpisodeIndex > 0 ? playableEpisodes[activeEpisodeIndex - 1] : null;
  const nextEpisode =
    activeEpisodeIndex >= 0 && activeEpisodeIndex < playableEpisodes.length - 1
      ? playableEpisodes[activeEpisodeIndex + 1]
      : null;

  const relatedTitles = useMemo(() => {
    if (!title) return [];
    return getRelatedTitles(title, activeCatalogue.titles, 10);
  }, [title, activeCatalogue.titles]);

  usePageMeta(
    title
      ? activeEpisode
        ? `Watch ${title.displayTitle} — ${activeEpisode.title}`
        : `Watch ${title.displayTitle}`
      : 'Watch'
  );

  if (!title) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#F5F5F7]">Video not available</h1>
        <p className="text-sm text-[#A1A1AA]">
          The requested title could not be found in the approved catalogue.
        </p>
        <Link
          to="/"
          className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] text-[#080808] text-sm font-semibold inline-flex items-center"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  if (!activeVideoId) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <Lock className="w-8 h-8 text-[#E50914] mx-auto" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-[#F5F5F7]">
          Playback unavailable for {title.displayTitle}
        </h1>
        <p className="text-sm text-[#A1A1AA]">
          {title.editorialStatus === 'On hold'
            ? 'This title is currently on hold and cannot be played.'
            : 'This title does not yet have an explicitly approved and verified direct YouTube video source.'}
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to={`/title/${encodeURIComponent(title.slug)}`}
            className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] text-[#080808] text-sm font-semibold inline-flex items-center"
          >
            Back to Title Details
          </Link>
        </div>
      </div>
    );
  }

  const resumeSeconds = getResumePositionForVideo(
    personal,
    title.contentId,
    activeVideoId
  );

  const isSessionUnavailable = sessionUnavailableVideos.has(activeVideoId);

  const saved = isInWatchlist(title.contentId);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/title/${encodeURIComponent(title.slug)}`;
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
      // Ignore dismissed share sheet
    }
    window.setTimeout(() => setShareFeedback(null), 2200);
  };

  const selectEpisode = (ep: EpisodeRecord) => {
    const next = new URLSearchParams(searchParams);
    next.set('ep', ep.episodeId);
    next.delete('source');
    setSearchParams(next);
  };

  const selectSourceVariant = (sourceId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('source', sourceId);
    next.delete('ep');
    setSearchParams(next);
  };

  return (
    <div className="pb-12">
      {/* Top watch navigation bar */}
      <div
        className={`mx-auto px-4 sm:px-6 lg:px-12 pt-2 pb-2 flex flex-wrap items-center justify-between gap-3 ${
          cinemaMode ? 'max-w-none' : 'max-w-[1360px]'
        }`}
      >
        <button
          type="button"
          onClick={() => navigate(`/title/${encodeURIComponent(title.slug)}`)}
          className="min-h-[40px] px-3 -ml-3 rounded-[4px] text-sm font-medium text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to {title.displayTitle}</span>
        </button>

        {resumeSeconds > 2 && (
          <button
            type="button"
            onClick={() => restartProgress(title.contentId, activeVideoId)}
            className="min-h-[38px] px-3 rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/15 text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Start from beginning</span>
          </button>
        )}
      </div>

      {/* Theater-Black Player Stage */}
      <div className="bg-black border-y border-white/[0.06] py-1 sm:py-3">
        <div
          className={`mx-auto ${
            cinemaMode ? 'max-w-none px-0 sm:px-4' : 'max-w-[1360px] px-4 sm:px-6 lg:px-12'
          }`}
        >
          {isSessionUnavailable && (
            <div
              role="status"
              className="mb-3 rounded-[4px] bg-[#1A1414] border border-[#E50914]/50 px-4 py-2.5 text-xs sm:text-sm text-[#F5F5F7]"
            >
              YouTube reported a playback restriction for this video during your session. Editorial approval was not altered; you can retry or use the official YouTube link below.
            </div>
          )}

          <YouTubePlayer
            videoId={activeVideoId}
            title={activeEpisode ? `${title.displayTitle} — ${activeEpisode.title}` : title.displayTitle}
            subtitle={activeEpisode ? `S${activeEpisode.seasonNumber} E${activeEpisode.episodeNumber}` : title.browseCategory}
            artworkConfig={activeEpisode ? activeEpisode.artwork : title.artwork.backdrop}
            resumeSeconds={resumeSeconds}
            cinemaMode={cinemaMode}
            onToggleCinemaMode={() => setCinemaMode((c) => !c)}
            onProgress={(pos, dur, ended) =>
              saveProgress({
                contentId: title.contentId,
                videoId: activeVideoId,
                sourceId: activeSource?.sourceId,
                episodeId: activeEpisode?.episodeId,
                episodeLabel: activeEpisode
                  ? `S${activeEpisode.seasonNumber} E${activeEpisode.episodeNumber}`
                  : undefined,
                languageLabel: activeEpisode?.audioLanguage ?? activeSource?.audioLanguage,
                positionSeconds: pos,
                durationSeconds: dur,
                ended,
              })
            }
            onPlaybackError={(vid, code) => {
              if (code === 100 || code === 101 || code === 150) {
                markVideoUnavailableForSession(vid);
              }
            }}
          />
        </div>
      </div>

      {/* Title metadata, language variants, manual Previous/Next episode controls & Episode List */}
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-12 mt-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-white/[0.08] pb-6">
          <div className="space-y-1.5 min-w-0">
            <h1 dir="auto" className="text-xl sm:text-3xl font-extrabold text-[#F5F5F7] text-balance">
              {title.displayTitle}
            </h1>
            {activeEpisode && (
              <p dir="auto" className="text-sm sm:text-base font-medium text-[#D4D4D8]">
                Season {activeEpisode.seasonNumber}, Episode {activeEpisode.episodeNumber} ·{' '}
                {activeEpisode.title}
              </p>
            )}
            <p className="text-xs sm:text-sm text-[#A1A1AA]">
              {title.providerName ? `${title.providerName} · ` : ''}
              Audio: {activeEpisode?.audioLanguage ?? activeSource?.audioLanguage ?? title.languageRecorded}
              {(activeEpisode?.subtitleLanguages.length || activeSource?.subtitleLanguages.length)
                ? ` · Subtitles: ${(activeEpisode?.subtitleLanguages ?? activeSource?.subtitleLanguages ?? []).join(', ')}`
                : ''}
            </p>
          </div>

          {/* Quick actions (My List & Share) + Manual Previous / Next episode navigation */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => toggleWatchlist(title.contentId)}
              aria-pressed={saved}
              aria-label={saved ? 'Remove from My List' : 'Add to My List'}
              title={saved ? 'In My List' : 'Add to My List'}
              className={`min-h-[42px] px-3.5 rounded-[4px] border text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                saved
                  ? 'bg-white/15 border-white text-white'
                  : 'bg-[#111113] hover:bg-[#1E1E22] border-white/15 text-[#F5F5F7]'
              }`}
            >
              {saved ? (
                <Check className="w-4 h-4 text-[#E50914]" aria-hidden="true" />
              ) : (
                <Bookmark className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{saved ? 'In My List' : 'My List'}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label="Share title"
              title="Share"
              className="min-h-[42px] px-3.5 rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/15 text-xs sm:text-sm font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{shareFeedback || 'Share'}</span>
            </button>

            {(prevEpisode || nextEpisode) && (
              <>
                <button
                  type="button"
                  disabled={!prevEpisode}
                  onClick={() => prevEpisode && selectEpisode(prevEpisode)}
                  className="min-h-[42px] px-4 rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] disabled:opacity-40 disabled:cursor-not-allowed border border-white/15 text-sm font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={!nextEpisode}
                  onClick={() => nextEpisode && selectEpisode(nextEpisode)}
                  className="min-h-[42px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed text-sm font-bold text-[#080808] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Next Episode</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Language / video variant switcher (switching actually changes the real YouTube videoId!) */}
        {!activeEpisode && playableSources.length > 1 && (
          <section aria-label="Switch audio or language version" className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[#F5F5F7]">Language Versions</h2>
            <div className="flex flex-wrap gap-2">
              {playableSources.map((src) => {
                const active = activeSource?.sourceId === src.sourceId;
                return (
                  <button
                    key={src.sourceId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectSourceVariant(src.sourceId)}
                    className={`min-h-[40px] px-4 rounded-[4px] text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#F5F5F7] text-[#080808] border-[#F5F5F7] font-semibold'
                        : 'bg-[#111113] text-[#F5F5F7] border-white/15 hover:bg-[#1E1E22]'
                    }`}
                  >
                    {src.variantLabel || src.audioLanguage}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Episode Selector outside player */}
        {title.seasons.length > 0 && (
          <EpisodeList
            title={title}
            activeEpisodeId={activeEpisode?.episodeId}
            onSelectEpisode={selectEpisode}
          />
        )}

        {/* Onward Discovery: More Like This (no automatic video-to-video chaining) */}
        {relatedTitles.length > 0 && (
          <div className="-mx-4 sm:-mx-6 lg:-mx-12 pt-2">
            <ContentRail
              id="watch-related-titles"
              heading="More Like This"
              subtitle="Related curated selections"
              titles={relatedTitles}
              layout="landscape"
            />
          </div>
        )}
      </div>
    </div>
  );
}
