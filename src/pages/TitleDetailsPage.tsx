import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Bookmark,
  Check,
  ExternalLink,
  Lock,
  Play,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import { ArtworkImage } from '../components/ArtworkImage';
import { ContentRail } from '../components/ContentRail';
import { EpisodeList } from '../components/EpisodeList';
import { useCatalogue } from '../context/CatalogueContext';
import {
  extractContentIdFromRouteParam,
  getPlayableEpisodesForTitle,
  getPlayableSourcesForTitle,
  getRelatedTitles,
} from '../lib/catalogueAdapter';
import { getTitleDurationLabel } from '../lib/search';
import { usePageMeta } from '../lib/seo';
import { formatTimestamp, getLatestProgressForTitle } from '../lib/storage';

export function TitleDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const {
    activeCatalogue,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    getSecondaryArtworkVideoId,
    isInWatchlist,
    toggleWatchlist,
    personal,
  } = useCatalogue();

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

  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const activeSource = useMemo(() => {
    const pool = playableSources.length > 0 ? playableSources : titleSources;
    if (pool.length === 0) return null;
    return pool.find((s) => s.sourceId === selectedSourceId) ?? pool[0];
  }, [playableSources, titleSources, selectedSourceId]);

  const relatedTitles = useMemo(() => {
    if (!title) return [];
    return getRelatedTitles(title, activeCatalogue.titles, 10);
  }, [title, activeCatalogue.titles]);

  usePageMeta(
    title?.displayTitle,
    title?.synopsis || (title ? `${title.displayTitle} (${title.browseCategory}) on Deenflix.` : undefined)
  );

  if (!title) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#F5F5F7]">Title not available</h1>
        <p className="text-sm text-[#A1A1AA]">
          This title does not exist in the current library or has not been approved for public release yet.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="min-h-[44px] px-5 rounded-lg bg-[#F5F5F7] text-[#080808] text-sm font-semibold inline-flex items-center"
          >
            Back to Home
          </Link>
          <Link
            to="/explore"
            className="min-h-[44px] px-5 rounded-lg bg-[#262626] text-[#F5F5F7] text-sm font-semibold inline-flex items-center"
          >
            Explore Catalogue
          </Link>
        </div>
      </div>
    );
  }

  const saved = isInWatchlist(title.contentId);
  const progress = getLatestProgressForTitle(personal, title.contentId);
  const fallbackVideoId = getArtworkFallbackVideoId(title, activeSource?.videoId);
  const secondaryFallbackVideoId = getSecondaryArtworkVideoId(title);
  const canPlay = playableSources.length > 0 || playableEpisodes.length > 0;

  const watchHref =
    playableSources.length > 0
      ? `/watch/${encodeURIComponent(title.slug)}?source=${encodeURIComponent(
          (activeSource && playableSources.some((s) => s.sourceId === activeSource.sourceId)
            ? activeSource.sourceId
            : playableSources[0].sourceId)
        )}`
      : playableEpisodes.length > 0
      ? `/watch/${encodeURIComponent(title.slug)}?ep=${encodeURIComponent(
          playableEpisodes[0].episodeId
        )}`
      : '';

  const handleShare = async () => {
    const shareUrl = window.location.href;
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
      // User dismissed share sheet or clipboard unavailable
    }
    window.setTimeout(() => setShareFeedback(null), 2500);
  };

  const metaParts = [title.browseCategory, title.format, title.productionStyle].filter(Boolean);
  if (title.durationMinutes && title.durationMinutes > 0) {
    metaParts.push(getTitleDurationLabel(title.durationMinutes));
  }

  return (
    <div className="pb-14">
      {/* Cinematic Backdrop Header bleeding cleanly under sticky header */}
      <section className="relative -mt-14 md:-mt-16 pt-14 md:pt-16 w-full min-h-[460px] sm:min-h-[520px] lg:min-h-[600px] bg-[#080808] overflow-hidden">
        <div className="absolute inset-0">
          <ArtworkImage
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
            className="absolute inset-0 bg-gradient-to-b from-[#080808]/80 via-transparent to-[#080808]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#080808] via-[#080808]/60 to-transparent"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#080808]/95 via-[#080808]/65 to-[#080808]/20"
          />
        </div>

        <div className="relative z-10 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 pt-20 sm:pt-28 pb-10 sm:pb-12 flex flex-col justify-end min-h-[460px] sm:min-h-[520px] lg:min-h-[600px]">
          <div className="max-w-2xl space-y-3.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#D4D4D8]">
              <span className="text-[#E50914] font-black tracking-tighter text-base leading-none">
                D
              </span>
              <span>{metaParts.join(' · ')}</span>
            </div>

            <h1
              dir="auto"
              className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08] text-balance drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]"
            >
              {title.displayTitle}
            </h1>

            {title.originalTitle && title.originalTitle !== title.displayTitle && (
              <p dir="auto" className="text-sm sm:text-base text-[#A1A1AA]">
                Original title: {title.originalTitle}
              </p>
            )}

            {title.providerName && (
              <p className="text-xs sm:text-sm text-[#D4D4D8]">
                Presented by <span className="font-semibold text-white">{title.providerName}</span>
              </p>
            )}

            {title.synopsis && (
              <p
                dir="auto"
                className="text-sm sm:text-[15px] text-[#E5E5E7]/90 leading-relaxed max-w-2xl drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]"
              >
                {title.synopsis}
              </p>
            )}

            {/* Netflix Action Row: single dominant white CTA + circular quick-actions */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              {canPlay ? (
                <Link
                  to={watchHref}
                  className="min-h-[46px] px-7 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] font-bold text-sm sm:text-base inline-flex items-center gap-2.5 transition-colors shadow-lg whitespace-nowrap shrink-0"
                >
                  <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                  <span>
                    {progress && !progress.completed && progress.positionSeconds > 0
                      ? `Resume (${formatTimestamp(progress.positionSeconds)})`
                      : 'Play'}
                  </span>
                </Link>
              ) : activeSource?.youtubeUrl &&
                title.editorialStatus !== 'On hold' &&
                (activeSource.referenceType === 'Playlist' ||
                  activeSource.referenceType === 'Channel') ? (
                <a
                  href={activeSource.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-6 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] font-bold text-sm sm:text-base inline-flex items-center gap-2 transition-colors shadow-lg whitespace-nowrap shrink-0"
                >
                  <span>Open {activeSource.referenceType} on YouTube</span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="min-h-[46px] px-6 rounded-[4px] bg-[#262626] text-[#A1A1AA] font-semibold text-sm inline-flex items-center gap-2 cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {title.editorialStatus === 'On hold'
                      ? 'Currently On Hold'
                      : 'Direct Video Coming Soon'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => toggleWatchlist(title.contentId)}
                aria-pressed={saved}
                aria-label={saved ? 'Remove from My List' : 'Add to My List'}
                title={saved ? 'In My List' : 'Add to My List'}
                className={`w-11 h-11 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                  saved
                    ? 'border-white bg-white/15 text-white'
                    : 'border-white/35 bg-[#141414]/75 hover:border-white hover:bg-white/15 text-[#F5F5F7]'
                }`}
              >
                {saved ? (
                  <Check className="w-5 h-5 text-[#E50914]" aria-hidden="true" />
                ) : (
                  <Bookmark className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share title"
                title="Share"
                className="w-11 h-11 rounded-full border border-white/35 bg-[#141414]/75 hover:border-white hover:bg-white/15 text-[#F5F5F7] flex items-center justify-center transition-colors shrink-0"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
              </button>

              {shareFeedback && (
                <span className="text-xs font-medium text-[#D4D4D8] px-1">
                  {shareFeedback}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Open Architectural Editorial Details */}
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 mt-4 space-y-10">
        <div className="border-t border-white/[0.08] pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          {/* Left: Language variants & metadata */}
          <div className="lg:col-span-7 space-y-8">
            {(playableSources.length > 1 || titleSources.length > 1) && (
              <section
                aria-label="Language and video variants"
                className="space-y-3"
              >
                <h2 className="text-sm font-semibold text-[#F5F5F7]">
                  Available Language & Source Variants
                </h2>
                <div className="flex flex-wrap gap-2">
                  {(playableSources.length > 0 ? playableSources : titleSources).map((src) => {
                    const active = activeSource?.sourceId === src.sourceId;
                    return (
                      <button
                        key={src.sourceId}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedSourceId(src.sourceId)}
                        className={`min-h-[40px] px-4 rounded-[4px] text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#F5F5F7] text-[#080808] border-[#F5F5F7] font-semibold'
                            : 'bg-[#111113] text-[#F5F5F7] border-white/15 hover:bg-[#1E1E22]'
                        }`}
                      >
                        {src.variantLabel || src.audioLanguage}
                        {src.subtitleLanguages.length > 0
                          ? ` · Subs: ${src.subtitleLanguages.join(', ')}`
                          : ''}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section aria-label="Title information" className="space-y-5">
              <h2 className="text-sm font-semibold text-[#F5F5F7]">About this title</h2>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-5 text-sm">
                <div>
                  <dt className="text-xs text-[#71717A]">Audio</dt>
                  <dd className="mt-1 text-[#F5F5F7] font-medium">
                    {title.audioLanguages.join(', ') || 'Unknown'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#71717A]">Subtitles</dt>
                  <dd className="mt-1 text-[#F5F5F7] font-medium">
                    {title.subtitleLanguages.length > 0
                      ? title.subtitleLanguages.join(', ')
                      : title.subtitlesStatus || 'Unknown'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#71717A]">Duration</dt>
                  <dd className="mt-1 text-[#F5F5F7] font-medium tabular-nums">
                    {getTitleDurationLabel(title.durationMinutes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#71717A]">Catalogue ID</dt>
                  <dd className="mt-1 text-[#A1A1AA] font-mono-tabular text-xs">
                    {title.contentId}
                  </dd>
                </div>
              </dl>

              {(title.genres.length > 0 || title.collections.length > 0) && (
                <dl className="pt-4 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  {title.genres.length > 0 && (
                    <div>
                      <dt className="text-xs text-[#71717A]">Genres</dt>
                      <dd className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                        {title.genres.map((g) => (
                          <Link
                            key={g}
                            to={`/explore?genre=${encodeURIComponent(g)}`}
                            className="text-sm text-[#E5E5E7] underline decoration-white/25 underline-offset-4 hover:text-white hover:decoration-white"
                          >
                            {g}
                          </Link>
                        ))}
                      </dd>
                    </div>
                  )}
                  {title.collections.length > 0 && (
                    <div>
                      <dt className="text-xs text-[#71717A]">Collections</dt>
                      <dd className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                        {title.collections.map((c) => (
                          <Link
                            key={c}
                            to={`/explore?collection=${encodeURIComponent(c)}`}
                            className="text-sm text-[#A1A1AA] hover:text-white transition-colors"
                          >
                            {c}
                          </Link>
                        ))}
                      </dd>
                    </div>
                  )}
                </dl>
              )}

              {activeSource?.youtubeUrl && canPlay && (
                <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]">
                  <span>
                    Source: YouTube ({activeSource.creatorTitle || title.displayTitle})
                  </span>
                  <a
                    href={activeSource.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#F5F5F7] hover:underline"
                  >
                    <span>Open original on YouTube</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              )}
            </section>
          </div>

          {/* Right: Religious Content Advisories */}
          <div className="lg:col-span-5">
            <section
              aria-label="Religious content advisories"
              className="rounded-md bg-[#101012] border border-white/[0.08] p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#A1A1AA]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#F5F5F7]">
                  Religious Content Advisories
                </h2>
              </div>

              <dl className="divide-y divide-white/[0.06] text-sm">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#A1A1AA]">Music / Instruments</dt>
                  <dd className="font-medium text-[#F5F5F7]">{title.advisories.music}</dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#A1A1AA]">Prophet Depiction</dt>
                  <dd className="font-medium text-[#F5F5F7]">
                    {title.advisories.prophetDepiction}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#A1A1AA]">Sahabah Depiction</dt>
                  <dd className="font-medium text-[#F5F5F7]">
                    {title.advisories.sahabahDepiction}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#A1A1AA]">Content Maturity</dt>
                  <dd className="font-medium text-[#F5F5F7]">
                    {title.advisories.contentMaturity}
                  </dd>
                </div>
              </dl>

              {title.advisories.notes && (
                <p className="text-xs text-[#A1A1AA] pt-1 leading-relaxed">
                  {title.advisories.notes}
                </p>
              )}

              <p className="text-[11px] text-[#71717A] leading-relaxed">
                Unverified or unknown advisories indicate that a human reviewer has not yet recorded a finding. Advisories are never inferred automatically.
              </p>
            </section>
          </div>
        </div>

        {/* Seasons & Episodes */}
        {title.seasons.length > 0 && <EpisodeList title={title} />}

        {/* Related Titles */}
        {relatedTitles.length > 0 && (
          <div className="-mx-4 sm:-mx-6 lg:-mx-12">
            <ContentRail
              id="related-titles"
              heading="More Like This"
              titles={relatedTitles}
              layout="landscape"
            />
          </div>
        )}
      </div>
    </div>
  );
}
