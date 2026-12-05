import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Check, FolderPlus, Play } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import {
  getResumePositionForVideo,
  makeExternalContentId,
} from '../lib/storage';
import type { DiscoveredYouTubeVideo } from '../types/catalogue';

interface DiscoveredVideoCardProps {
  video: DiscoveredYouTubeVideo;
}

export function DiscoveredVideoCard({ video }: DiscoveredVideoCardProps) {
  const {
    studioEnabled,
    personal,
    isExternalInWatchlist,
    toggleExternalWatchlist,
    importDiscoveredToDraft,
  } = useCatalogue();

  const [importing, setImporting] = useState(false);
  const [importNote, setImportNote] = useState<string | null>(null);

  const saved = isExternalInWatchlist(video.videoId);
  const externalContentId = makeExternalContentId(video.videoId);
  const resumeSeconds = getResumePositionForVideo(
    personal,
    externalContentId,
    video.videoId
  );
  const historyEntry = personal.history.find(
    (h) => h.contentId === externalContentId && h.videoId === video.videoId
  );

  const classificationLabel =
    video.classification === 'full-length'
      ? 'Full-Length'
      : video.classification === 'clip-or-trailer'
      ? 'Clip / Trailer'
      : null;

  const trustLabel =
    video.trustTier === 'trusted-channel' ? 'Trusted Channel' : 'Filtered YouTube';

  const metaParts = [
    'External · Unverified',
    trustLabel,
    classificationLabel,
    video.durationLabel !== 'Unknown duration' ? video.durationLabel : null,
  ].filter(Boolean);

  const handleImportDraft = async () => {
    if (!studioEnabled || importing) return;
    setImporting(true);
    try {
      const res = await importDiscoveredToDraft(video);
      setImportNote(res.alreadyExists ? `In drafts (${res.contentId})` : `Draft created (${res.contentId})`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <article className="group flex flex-col justify-between rounded-[6px] bg-[#101012] border border-white/[0.08] hover:border-white/25 overflow-hidden transition-colors">
      <div>
        <Link
          to={`/watch/yt/${encodeURIComponent(video.videoId)}`}
          state={{ video }}
          aria-label={`Watch ${video.title} on Deenflix external player`}
          className="relative block aspect-video bg-[#141414] overflow-hidden"
        >
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
          />

          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <span className="w-11 h-11 rounded-full bg-white text-[#080808] flex items-center justify-center shadow-xl">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </span>
          </span>

          {video.durationLabel !== 'Unknown duration' && (
            <span className="absolute right-2 bottom-2 px-1.5 py-0.5 rounded-[3px] bg-black/80 text-[11px] font-semibold text-[#F5F5F7] tabular-nums">
              {video.durationLabel}
            </span>
          )}

          {historyEntry && historyEntry.percentComplete > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25">
              <div
                className="h-full bg-[#E50914]"
                style={{ width: `${Math.min(100, historyEntry.percentComplete)}%` }}
              />
            </div>
          )}
        </Link>

        <div className="p-3.5 space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA] line-clamp-1">
            {metaParts.join(' · ')}
          </p>

          <Link
            to={`/watch/yt/${encodeURIComponent(video.videoId)}`}
            state={{ video }}
            dir="auto"
            className="block text-sm font-semibold text-[#F5F5F7] hover:text-white leading-snug line-clamp-2"
          >
            {video.title}
          </Link>

          <p className="text-xs text-[#A1A1AA] line-clamp-1">
            {video.matchedTrustedChannelLabel
              ? `${video.channelTitle} · ${video.matchedTrustedChannelLabel}`
              : video.channelTitle}
          </p>

          {video.alreadyInCatalogue && video.matchingTitleSlug && (
            <p className="text-[11px] text-[#D4D4D8] pt-0.5">
              Already in Deenflix:{' '}
              <Link
                to={`/title/${encodeURIComponent(video.matchingTitleSlug)}`}
                className="underline underline-offset-2 text-white hover:text-[#E50914]"
              >
                {video.matchingTitleDisplay || 'View title'}
              </Link>
            </p>
          )}
        </div>
      </div>

      <div className="px-3.5 pb-3.5 pt-1 flex flex-wrap items-center gap-2">
        <Link
          to={`/watch/yt/${encodeURIComponent(video.videoId)}`}
          state={{ video }}
          className="min-h-[36px] px-3 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          <span>{resumeSeconds > 2 ? 'Resume' : 'Watch'}</span>
        </Link>

        <button
          type="button"
          onClick={() =>
            toggleExternalWatchlist({
              videoId: video.videoId,
              title: video.title,
              channelId: video.channelId,
              channelTitle: video.channelTitle,
              thumbnailUrl: video.thumbnailUrl,
              durationSeconds: video.durationSeconds,
              durationLabel: video.durationLabel,
              publishedAt: video.publishedAt,
              classification: video.classification,
              trustTier: video.trustTier,
            })
          }
          aria-pressed={saved}
          aria-label={saved ? `Remove ${video.title} from My List` : `Save ${video.title} to My List`}
          className={`min-h-[36px] px-2.5 rounded-[4px] border text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
            saved
              ? 'bg-white/15 border-white text-white'
              : 'bg-[#18181B] hover:bg-[#242429] border-white/15 text-[#E5E5E7]'
          }`}
        >
          {saved ? (
            <Check className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
          ) : (
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{saved ? 'Saved' : 'My List'}</span>
        </button>

        {studioEnabled && (
          <button
            type="button"
            onClick={handleImportDraft}
            disabled={importing}
            aria-label={`Import ${video.title} into Studio draft`}
            title="Import to Studio Draft (Review required)"
            className="min-h-[36px] px-2.5 rounded-[4px] bg-[#18181B] hover:bg-[#242429] border border-white/15 text-xs font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <FolderPlus className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
            <span>{importNote ?? (importing ? 'Importing...' : 'Draft')}</span>
          </button>
        )}
      </div>
    </article>
  );
}
