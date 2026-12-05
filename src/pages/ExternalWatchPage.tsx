import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ExternalLink,
  FolderPlus,
  RotateCcw,
  Share2,
} from 'lucide-react';
import { YouTubePlayer } from '../components/YouTubePlayer';
import { useCatalogue } from '../context/CatalogueContext';
import { usePageMeta } from '../lib/seo';
import {
  getResumePositionForVideo,
  makeExternalContentId,
} from '../lib/storage';
import { getYouTubeThumbnailUrl, isValidYouTubeVideoId } from '../lib/youtube';
import type {
  DiscoveredYouTubeVideo,
  ExternalVideoSnapshot,
} from '../types/catalogue';

interface LocationVideoState {
  video?: DiscoveredYouTubeVideo | ExternalVideoSnapshot;
}

export function ExternalWatchPage() {
  const { videoId = '' } = useParams<{ videoId: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const {
    activeCatalogue,
    studioEnabled,
    personal,
    saveProgress,
    restartProgress,
    isExternalInWatchlist,
    toggleExternalWatchlist,
    sessionUnavailableVideos,
    markVideoUnavailableForSession,
    importDiscoveredToDraft,
  } = useCatalogue();

  const [cinemaMode, setCinemaMode] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const cleanVideoId = videoId.trim();
  const validId = isValidYouTubeVideoId(cleanVideoId);
  const externalContentId = makeExternalContentId(cleanVideoId);

  const snapshot: ExternalVideoSnapshot = useMemo(() => {
    const navVideo = (location.state as LocationVideoState | null)?.video;
    const savedWatchlist = personal.externalWatchlist.find(
      (item) => item.videoId === cleanVideoId
    );
    const savedHistory = personal.history.find(
      (h) => h.videoId === cleanVideoId && h.externalSnapshot
    )?.externalSnapshot;

    const base = navVideo ?? savedWatchlist ?? savedHistory;
    const fallbackThumb = getYouTubeThumbnailUrl(cleanVideoId) ?? '';
    const paramTitle = searchParams.get('title')?.trim();
    const paramChannel = searchParams.get('channel')?.trim();

    return {
      videoId: cleanVideoId,
      title: base?.title || paramTitle || 'External YouTube Video',
      channelId: base?.channelId || '',
      channelTitle: base?.channelTitle || paramChannel || 'YouTube',
      thumbnailUrl: base?.thumbnailUrl || fallbackThumb,
      durationSeconds: base?.durationSeconds ?? null,
      durationLabel: base?.durationLabel || 'External',
      publishedAt: base?.publishedAt,
      classification: base?.classification,
      trustTier: base?.trustTier,
    };
  }, [
    location.state,
    personal.externalWatchlist,
    personal.history,
    cleanVideoId,
    searchParams,
  ]);

  const curatedMatch = useMemo(() => {
    if (!validId) return null;
    const src = activeCatalogue.sources.find((s) => s.videoId === cleanVideoId);
    if (!src) return null;
    return activeCatalogue.titles.find((t) => t.contentId === src.contentId) ?? null;
  }, [validId, activeCatalogue.sources, activeCatalogue.titles, cleanVideoId]);

  usePageMeta(
    validId ? `Watch: ${snapshot.title}` : 'External Video Unavailable',
    'Watch discovered external YouTube content through Deenflix.'
  );

  if (!validId) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#F5F5F7]">Invalid video reference</h1>
        <p className="text-sm text-[#A1A1AA]">
          The requested YouTube video identifier could not be verified.
        </p>
        <Link
          to="/search"
          className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] text-[#080808] text-sm font-semibold inline-flex items-center"
        >
          Back to Search
        </Link>
      </div>
    );
  }

  const resumeSeconds = getResumePositionForVideo(
    personal,
    externalContentId,
    cleanVideoId
  );
  const saved = isExternalInWatchlist(cleanVideoId);
  const isSessionUnavailable = sessionUnavailableVideos.has(cleanVideoId);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/watch/yt/${encodeURIComponent(cleanVideoId)}?title=${encodeURIComponent(snapshot.title)}&channel=${encodeURIComponent(snapshot.channelTitle)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${snapshot.title} · Deenflix Discovery`,
          url: shareUrl,
        });
        setShareFeedback('Shared');
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback('Link copied');
      }
    } catch {
      // Ignore cancelled share sheet
    }
    window.setTimeout(() => setShareFeedback(null), 2200);
  };

  const handleImportToDraft = async () => {
    if (!studioEnabled || importing) return;
    setImporting(true);
    try {
      const navVideo = (location.state as LocationVideoState | null)?.video;
      const fullRecord: DiscoveredYouTubeVideo = {
        videoId: cleanVideoId,
        title: snapshot.title,
        description:
          navVideo && 'description' in navVideo ? navVideo.description : '',
        channelId: snapshot.channelId,
        channelTitle: snapshot.channelTitle,
        publishedAt: snapshot.publishedAt ?? '',
        thumbnailUrl: snapshot.thumbnailUrl,
        durationSeconds: snapshot.durationSeconds,
        durationLabel: snapshot.durationLabel,
        classification: snapshot.classification ?? 'standard',
        trustTier: snapshot.trustTier ?? 'filtered-external',
        relevanceScore: 0,
        embeddable: true,
      };
      const res = await importDiscoveredToDraft(fullRecord);
      setImportFeedback(res.message);
    } finally {
      setImporting(false);
    }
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
          onClick={() => navigate(-1)}
          className="min-h-[40px] px-3 -ml-3 rounded-[4px] text-sm font-medium text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back</span>
        </button>

        {resumeSeconds > 2 && (
          <button
            type="button"
            onClick={() => restartProgress(externalContentId, cleanVideoId)}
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
              YouTube reported a playback restriction for this video during your session. You can retry or open the original YouTube link below.
            </div>
          )}

          <YouTubePlayer
            videoId={cleanVideoId}
            title={snapshot.title}
            subtitle={snapshot.channelTitle}
            resumeSeconds={resumeSeconds}
            cinemaMode={cinemaMode}
            onToggleCinemaMode={() => setCinemaMode((c) => !c)}
            onProgress={(pos, dur, ended) =>
              saveProgress({
                contentId: externalContentId,
                videoId: cleanVideoId,
                languageLabel: 'External YouTube',
                externalSnapshot: {
                  ...snapshot,
                  durationSeconds: snapshot.durationSeconds ?? Math.round(dur),
                },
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

      {/* Video Metadata, Unverified Boundary Notice & Actions */}
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-12 mt-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-white/[0.08] pb-6">
          <div className="space-y-2 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A1A1AA]">
              External · Unverified
              {snapshot.trustTier === 'trusted-channel' ? ' · Trusted Channel Match' : ''}
              {snapshot.classification === 'full-length'
                ? ' · Full-Length'
                : snapshot.classification === 'clip-or-trailer'
                ? ' · Clip / Trailer'
                : ''}
            </p>
            <h1 dir="auto" className="text-xl sm:text-3xl font-extrabold text-[#F5F5F7] text-balance">
              {snapshot.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA]">
              {snapshot.channelTitle}
              {snapshot.durationLabel && snapshot.durationLabel !== 'External'
                ? ` · ${snapshot.durationLabel}`
                : ''}
              {' · '}Not curated or religiously reviewed by Deenflix
            </p>

            {curatedMatch && (
              <p className="text-xs text-[#D4D4D8] pt-1">
                Also listed in the Deenflix catalogue:{' '}
                <Link
                  to={`/title/${encodeURIComponent(curatedMatch.slug)}`}
                  className="text-white underline underline-offset-4 hover:text-[#E50914]"
                >
                  Open {curatedMatch.displayTitle}
                </Link>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => toggleExternalWatchlist(snapshot)}
              aria-pressed={saved}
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
              className="min-h-[42px] px-3.5 rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/15 text-xs sm:text-sm font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{shareFeedback || 'Share'}</span>
            </button>

            {studioEnabled && (
              <button
                type="button"
                onClick={handleImportToDraft}
                disabled={importing}
                className="min-h-[42px] px-3.5 rounded-[4px] bg-[#141416] hover:bg-[#1E1E22] border border-white/15 text-xs sm:text-sm font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <FolderPlus className="w-4 h-4 text-[#E50914]" aria-hidden="true" />
                <span>{importing ? 'Importing...' : 'Import to Studio Draft'}</span>
              </button>
            )}
          </div>
        </div>

        {importFeedback && (
          <div className="rounded-[4px] bg-[#101012] border border-white/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[#F5F5F7]">
            <span>{importFeedback}</span>
            <Link
              to="/studio"
              className="text-xs font-semibold text-white underline underline-offset-4 hover:text-[#E50914] inline-flex items-center gap-1"
            >
              <span>Review in Studio</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
