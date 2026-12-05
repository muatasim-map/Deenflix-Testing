import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, RotateCcw, Trash2 } from 'lucide-react';
import { ArtworkImage } from '../components/ArtworkImage';
import { ContentCard } from '../components/ContentCard';
import { useCatalogue } from '../context/CatalogueContext';
import { isTitlePlayableInApp } from '../lib/catalogueAdapter';
import { usePageMeta } from '../lib/seo';
import { formatTimestamp, isExternalContentId } from '../lib/storage';
import type {
  ExternalVideoSnapshot,
  TitleRecord,
  WatchProgressEntry,
} from '../types/catalogue';

type ResolvedHistoryItem =
  | { kind: 'curated'; entry: WatchProgressEntry; title: TitleRecord }
  | { kind: 'external'; entry: WatchProgressEntry; snapshot: ExternalVideoSnapshot };

export function MyListPage() {
  usePageMeta('My List', 'Your saved watchlist and local watch history on Deenflix.');
  const {
    activeCatalogue,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    getSecondaryArtworkVideoId,
    personal,
    toggleWatchlist,
    toggleExternalWatchlist,
    restartProgress,
    deleteHistoryItem,
    clearHistory,
  } = useCatalogue();

  const [confirmClear, setConfirmClear] = useState(false);

  const titlesById = useMemo(() => {
    const map = new Map<string, TitleRecord>();
    for (const t of activeCatalogue.titles) {
      map.set(t.contentId, t);
    }
    return map;
  }, [activeCatalogue.titles]);

  const savedTitles = useMemo(
    () =>
      personal.watchlist
        .map((w) => titlesById.get(w.contentId))
        .filter((t): t is TitleRecord => Boolean(t)),
    [personal.watchlist, titlesById]
  );

  const savedExternalVideos = personal.externalWatchlist;

  const historyItems: ResolvedHistoryItem[] = useMemo(() => {
    const list: ResolvedHistoryItem[] = [];
    for (const entry of personal.history) {
      if (isExternalContentId(entry.contentId) && entry.externalSnapshot) {
        list.push({
          kind: 'external',
          entry,
          snapshot: entry.externalSnapshot,
        });
      } else {
        const title = titlesById.get(entry.contentId);
        if (title) {
          list.push({
            kind: 'curated',
            entry,
            title,
          });
        }
      }
    }
    return list;
  }, [personal.history, titlesById]);

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-8 sm:py-10 space-y-10">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#F5F5F7]">
          My List
        </h1>
        <p className="text-xs sm:text-sm text-[#A1A1AA] max-w-2xl">
          Your saved watchlist and Continue Watching history are stored locally in this browser only. Clearing browser site data will remove them.
        </p>
      </div>

      {/* Saved Curated Titles */}
      <section aria-labelledby="saved-watchlist-heading" className="space-y-4">
        <h2
          id="saved-watchlist-heading"
          className="text-lg sm:text-2xl font-bold text-[#F5F5F7]"
        >
          Saved Titles ({savedTitles.length})
        </h2>

        {savedTitles.length === 0 ? (
          <div className="rounded-md bg-[#101012] border border-white/[0.08] p-8 text-center space-y-3">
            <p className="text-base font-semibold text-[#F5F5F7]">
              No curated titles saved yet
            </p>
            <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
              Open any title and select <strong className="text-[#F5F5F7]">Add to My List</strong> to save it here for later viewing.
            </p>
            <Link
              to="/explore"
              className="mt-2 inline-flex items-center min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-semibold"
            >
              Explore Catalogue
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {savedTitles.map((title) => (
              <div key={title.contentId} className="space-y-1.5">
                <ContentCard title={title} layout="landscape" />
                <button
                  type="button"
                  onClick={() => toggleWatchlist(title.contentId)}
                  className="text-xs text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1 py-0.5"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Remove from My List
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Saved External YouTube Discoveries */}
      {savedExternalVideos.length > 0 && (
        <section aria-labelledby="saved-external-heading" className="space-y-4">
          <div className="space-y-1">
            <h2
              id="saved-external-heading"
              className="text-lg sm:text-2xl font-bold text-[#F5F5F7]"
            >
              Saved External YouTube Videos ({savedExternalVideos.length})
            </h2>
            <p className="text-xs text-[#A1A1AA]">
              Personal bookmarks from Deenflix Discovery · External sources are unverified and not part of the curated catalogue.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {savedExternalVideos.map((item) => (
              <div key={item.videoId} className="space-y-1.5">
                <Link
                  to={`/watch/yt/${encodeURIComponent(item.videoId)}`}
                  state={{ video: item }}
                  className="group block rounded-[4px] overflow-hidden bg-[#101012] border border-white/[0.08] hover:border-white/25 transition-colors"
                >
                  <div className="relative aspect-video bg-[#141414] overflow-hidden">
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                  <div className="p-2.5 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA]">
                      External · Unverified
                    </p>
                    <h3
                      dir="auto"
                      className="text-[13px] font-medium text-[#F5F5F7] line-clamp-1"
                    >
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-[#A1A1AA] line-clamp-1">
                      {item.channelTitle}
                      {item.durationLabel && item.durationLabel !== 'External'
                        ? ` · ${item.durationLabel}`
                        : ''}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => toggleExternalWatchlist(item)}
                  className="text-xs text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1 py-0.5"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Remove from My List
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Continue Watching / Watch History */}
      <section aria-labelledby="watch-history-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="watch-history-heading"
            className="text-lg sm:text-2xl font-bold text-[#F5F5F7]"
          >
            Watch History ({historyItems.length})
          </h2>

          {historyItems.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[38px] px-3.5 rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/15 text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear all history
            </button>
          )}

          {confirmClear && (
            <div className="flex items-center gap-2 bg-[#101012] border border-[#E50914]/60 rounded-[4px] px-3 py-1.5">
              <span className="text-xs text-[#F5F5F7]">Clear all local watch history?</span>
              <button
                type="button"
                onClick={() => {
                  clearHistory();
                  setConfirmClear(false);
                }}
                className="px-3 py-1 rounded-[4px] bg-[#E50914] text-white text-xs font-semibold"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1 rounded-[4px] bg-[#262626] text-[#F5F5F7] text-xs font-medium"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {historyItems.length === 0 ? (
          <div className="rounded-md bg-[#101012] border border-white/[0.08] p-8 text-center space-y-2">
            <p className="text-base font-semibold text-[#F5F5F7]">No watch history yet</p>
            <p className="text-sm text-[#A1A1AA]">
              Playback progress is recorded automatically once you start watching a video.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06] border-y border-white/[0.08]">
            {historyItems.map((item) => {
              if (item.kind === 'external') {
                const { entry, snapshot } = item;
                return (
                  <li
                    key={entry.key}
                    className="py-4 flex flex-col sm:flex-row sm:items-center gap-4"
                  >
                    <div className="relative w-full sm:w-48 aspect-video shrink-0 rounded-[4px] overflow-hidden bg-[#141414]">
                      <img
                        src={snapshot.thumbnailUrl}
                        alt={snapshot.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-1 bg-black/70">
                        <div
                          className="h-full bg-[#E50914]"
                          style={{ width: `${Math.min(100, entry.percentComplete)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A1A1AA]">
                        External · Unverified
                      </p>
                      <Link
                        to={`/watch/yt/${encodeURIComponent(entry.videoId)}`}
                        state={{ video: snapshot }}
                        dir="auto"
                        className="text-base font-semibold text-[#F5F5F7] hover:underline block"
                      >
                        {snapshot.title}
                      </Link>
                      <p className="text-xs text-[#A1A1AA] tabular-nums">
                        {entry.completed
                          ? 'Completed'
                          : `Resume at ${formatTimestamp(entry.positionSeconds)} of ${formatTimestamp(entry.durationSeconds)} (${entry.percentComplete}%)`}
                        {` · ${snapshot.channelTitle}`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Link
                        to={`/watch/yt/${encodeURIComponent(entry.videoId)}`}
                        state={{ video: snapshot }}
                        className="min-h-[38px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        <span>{entry.completed ? 'Watch again' : 'Resume'}</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => restartProgress(entry.contentId, entry.videoId)}
                        aria-label={`Restart progress for ${snapshot.title}`}
                        className="min-h-[38px] px-3 rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/15 text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Restart</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHistoryItem(entry.key)}
                        aria-label={`Remove ${snapshot.title} from history`}
                        className="min-h-[38px] min-w-[38px] rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/15 text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              }

              const { entry, title } = item;
              const playable = isTitlePlayableInApp(
                title,
                activeCatalogue.sources,
                requireStrictApproval
              );
              const watchHref = `/watch/${encodeURIComponent(title.slug)}${
                entry.episodeId
                  ? `?ep=${encodeURIComponent(entry.episodeId)}`
                  : entry.sourceId
                  ? `?source=${encodeURIComponent(entry.sourceId)}`
                  : ''
              }`;

              return (
                <li
                  key={entry.key}
                  className="py-4 flex flex-col sm:flex-row sm:items-center gap-4"
                >
                  <div className="relative w-full sm:w-48 shrink-0 rounded-[4px] overflow-hidden bg-[#141414]">
                    <ArtworkImage
                      slot="thumbnail"
                      title={title.displayTitle}
                      config={title.artwork.thumbnail}
                      fallbackVideoId={getArtworkFallbackVideoId(title, entry.videoId)}
                      secondaryFallbackVideoId={getSecondaryArtworkVideoId(title)}
                    />
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-black/70">
                      <div
                        className="h-full bg-[#E50914]"
                        style={{ width: `${Math.min(100, entry.percentComplete)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <Link
                      to={`/title/${encodeURIComponent(title.slug)}`}
                      dir="auto"
                      className="text-base font-semibold text-[#F5F5F7] hover:underline"
                    >
                      {title.displayTitle}
                    </Link>
                    <p className="text-xs text-[#A1A1AA] tabular-nums">
                      {entry.completed
                        ? 'Completed'
                        : `Resume at ${formatTimestamp(entry.positionSeconds)} of ${formatTimestamp(entry.durationSeconds)} (${entry.percentComplete}%)`}
                      {entry.episodeLabel ? ` · ${entry.episodeLabel}` : ''}
                      {entry.languageLabel ? ` · ${entry.languageLabel}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {playable && (
                      <Link
                        to={watchHref}
                        className="min-h-[38px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        <span>{entry.completed ? 'Watch again' : 'Resume'}</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => restartProgress(entry.contentId, entry.videoId)}
                      aria-label={`Restart progress for ${title.displayTitle}`}
                      className="min-h-[38px] px-3 rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/15 text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Restart</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteHistoryItem(entry.key)}
                      aria-label={`Remove ${title.displayTitle} from history`}
                      className="min-h-[38px] min-w-[38px] rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/15 text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
