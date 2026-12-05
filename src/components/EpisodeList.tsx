import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Play } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { isEpisodePlayableInApp } from '../lib/catalogueAdapter';
import { getTitleDurationLabel } from '../lib/search';
import { makeProgressKey } from '../lib/storage';
import type { EpisodeRecord, TitleRecord } from '../types/catalogue';
import { ArtworkImage } from './ArtworkImage';

interface EpisodeListProps {
  title: TitleRecord;
  activeEpisodeId?: string;
  onSelectEpisode?: (episode: EpisodeRecord) => void;
}

export function EpisodeList({
  title,
  activeEpisodeId,
  onSelectEpisode,
}: EpisodeListProps) {
  const { personal, requireStrictApproval } = useCatalogue();
  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number>(
    title.seasons[0]?.seasonNumber ?? 1
  );

  if (title.seasons.length === 0) return null;

  const activeSeason =
    title.seasons.find((s) => s.seasonNumber === selectedSeasonNum) ?? title.seasons[0];

  const sortedEpisodes = [...(activeSeason?.episodes ?? [])].sort(
    (a, b) => a.episodeNumber - b.episodeNumber
  );

  return (
    <section aria-label="Seasons and episodes" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl sm:text-2xl font-bold text-[#F5F5F7]">Episodes</h2>

        {title.seasons.length > 1 && (
          <label className="inline-flex items-center gap-2">
            <span className="text-xs font-medium text-[#A1A1AA]">Season</span>
            <select
              value={activeSeason.seasonNumber}
              onChange={(e) => setSelectedSeasonNum(Number(e.target.value))}
              className="min-h-[38px] px-3 rounded-[4px] bg-[#111113] border border-white/15 text-sm text-[#F5F5F7]"
            >
              {title.seasons.map((season) => (
                <option key={season.seasonNumber} value={season.seasonNumber}>
                  {season.label || `Season ${season.seasonNumber}`} ({season.episodes.length})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {sortedEpisodes.length === 0 ? (
        <div className="rounded-md bg-[#101012] border border-white/[0.08] p-5 text-sm text-[#A1A1AA]">
          No episodes are listed for this season yet.
        </div>
      ) : (
        <ol className="divide-y divide-white/[0.06] border-y border-white/[0.08]">
          {sortedEpisodes.map((ep) => {
            const playable = isEpisodePlayableInApp(title, ep, requireStrictApproval);
            const isCurrent = activeEpisodeId === ep.episodeId;
            const prog = personal.history.find(
              (h) => h.key === makeProgressKey(title.contentId, ep.videoId)
            );
            const watchUrl = `/watch/${encodeURIComponent(title.slug)}?ep=${encodeURIComponent(ep.episodeId)}`;

            return (
              <li
                key={ep.episodeId}
                className={`py-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-colors ${
                  isCurrent
                    ? 'bg-white/[0.05] -mx-3 px-3 rounded-[4px]'
                    : 'hover:bg-white/[0.025] -mx-3 px-3 rounded-[4px]'
                }`}
              >
                <div className="relative w-full sm:w-48 shrink-0 rounded-[4px] overflow-hidden bg-[#141414]">
                  <ArtworkImage
                    slot="episode"
                    title={ep.title}
                    subtitle={`E${ep.episodeNumber}`}
                    config={ep.artwork}
                    fallbackVideoId={ep.videoId}
                    alt={`${title.displayTitle} — Episode ${ep.episodeNumber}: ${ep.title}`}
                  />
                  {prog && prog.percentComplete > 0 && (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-black/70">
                      <div
                        className="h-full bg-[#E50914]"
                        style={{ width: `${Math.min(100, prog.percentComplete)}%` }}
                      />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 dir="auto" className="text-sm sm:text-base font-semibold text-[#F5F5F7]">
                      <span className="font-mono-tabular text-[#A1A1AA] mr-2">
                        {ep.episodeNumber}.
                      </span>
                      {ep.title}
                    </h3>
                    <span className="text-xs text-[#A1A1AA] tabular-nums">
                      {getTitleDurationLabel(ep.durationMinutes)}
                    </span>
                  </div>

                  {ep.synopsis && (
                    <p dir="auto" className="text-xs sm:text-sm text-[#A1A1AA] line-clamp-2">
                      {ep.synopsis}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#A1A1AA]">
                    <span>Audio: {ep.audioLanguage}</span>
                    {ep.subtitleLanguages.length > 0 && (
                      <span>Subtitles: {ep.subtitleLanguages.join(', ')}</span>
                    )}
                    {prog && prog.percentComplete > 0 && (
                      <span className="text-[#F5F5F7] tabular-nums">
                        {prog.completed ? 'Completed' : `${prog.percentComplete}% watched`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {playable ? (
                    onSelectEpisode ? (
                      <button
                        type="button"
                        onClick={() => onSelectEpisode(ep)}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={`min-h-[40px] px-4 rounded-[4px] text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                          isCurrent
                            ? 'bg-[#E50914] text-white'
                            : 'bg-[#F5F5F7] hover:bg-white text-[#080808]'
                        }`}
                      >
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>{isCurrent ? 'Playing' : 'Play'}</span>
                      </button>
                    ) : (
                      <Link
                        to={watchUrl}
                        className="min-h-[40px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>Play</span>
                      </Link>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="min-h-[40px] px-4 rounded-[4px] bg-[#141416] border border-white/[0.08] text-[#A1A1AA] text-xs font-medium inline-flex items-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                    >
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Unavailable</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
