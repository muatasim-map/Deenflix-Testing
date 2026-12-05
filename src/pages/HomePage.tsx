import { Fragment, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Play, X } from 'lucide-react';
import { ComingSoonHome } from '../components/ComingSoonHome';
import { ContentRail } from '../components/ContentRail';
import { Hero } from '../components/Hero';
import { TopTenRail } from '../components/TopTenRail';
import { useCatalogue } from '../context/CatalogueContext';
import { isTitlePlayableInApp } from '../lib/catalogueAdapter';
import { usePageMeta } from '../lib/seo';
import { isExternalContentId } from '../lib/storage';
import type { ExternalVideoSnapshot, TitleRecord, WatchProgressEntry } from '../types/catalogue';

export function HomePage() {
  usePageMeta();
  const {
    isLoading,
    loadError,
    activeCatalogue,
    activeHomepage,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    personal,
    dismissRamadanBanner,
  } = useCatalogue();

  const titlesById = useMemo(() => {
    const map = new Map<string, TitleRecord>();
    for (const t of activeCatalogue.titles) {
      map.set(t.contentId, t);
    }
    return map;
  }, [activeCatalogue.titles]);

  // Continue Watching (only genuine local progress matching visible titles)
  const continueWatchingTitles = useMemo(() => {
    const seen = new Set<string>();
    const list: TitleRecord[] = [];
    for (const entry of personal.history) {
      if (entry.completed) continue;
      if (seen.has(entry.contentId)) continue;
      const title = titlesById.get(entry.contentId);
      if (title) {
        seen.add(entry.contentId);
        list.push(title);
      }
    }
    return list;
  }, [personal.history, titlesById]);

  const externalContinueItems = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ entry: WatchProgressEntry; snapshot: ExternalVideoSnapshot }> = [];
    for (const entry of personal.history) {
      if (entry.completed) continue;
      if (!isExternalContentId(entry.contentId) || !entry.externalSnapshot) continue;
      if (seen.has(entry.videoId)) continue;
      seen.add(entry.videoId);
      list.push({ entry, snapshot: entry.externalSnapshot });
    }
    return list.slice(0, 12);
  }, [personal.history]);

  // Featured Netflix billboard carousel (up to 5 curated highlights: explicit Studio pick first, then playable/visual epics)
  const heroSlides = useMemo(() => {
    if (!activeHomepage.hero.enabled) return [];
    const slides: TitleRecord[] = [];
    const seen = new Set<string>();
    const addSlide = (t?: TitleRecord | null) => {
      if (!t || t.archived || seen.has(t.contentId)) return;
      seen.add(t.contentId);
      slides.push(t);
    };

    if (activeHomepage.hero.featuredContentId) {
      addSlide(titlesById.get(activeHomepage.hero.featuredContentId));
    }

    // Include custom backdrop titles next
    for (const t of activeCatalogue.titles) {
      if (slides.length >= 5) break;
      if (
        t.editorialStatus !== 'On hold' &&
        (t.artwork.backdrop.mode === 'uploaded' || t.artwork.backdrop.mode === 'external')
      ) {
        addSlide(t);
      }
    }

    // Prioritize visually clean, directly playable Netflix-worthy spotlights
    const spotlightOrder = ['CS-001', 'HD-002', 'HD-005', 'DC-003', 'HD-006', 'MF-001'];
    for (const id of spotlightOrder) {
      if (slides.length >= 5) break;
      const cand = titlesById.get(id);
      if (cand && getArtworkFallbackVideoId(cand)) {
        addSlide(cand);
      }
    }

    // Ensure at least one directly playable title if available
    if (slides.length === 0) {
      const firstPlayable = activeCatalogue.titles.find((t) =>
        isTitlePlayableInApp(t, activeCatalogue.sources, requireStrictApproval)
      );
      addSlide(firstPlayable ?? activeCatalogue.titles[0]);
    }

    return slides.slice(0, 5);
  }, [
    activeHomepage.hero,
    activeCatalogue.titles,
    activeCatalogue.sources,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    titlesById,
  ]);

  // Ramadan optional collections (30-Day Watchlist, Last Ten Nights, Eid)
  const ramadanThirtyDay = useMemo(() => {
    if (!activeHomepage.ramadan.enabled || !activeHomepage.ramadan.thirtyDayEnabled) {
      return { titles: [] as TitleRecord[], kickers: {} as Record<string, string> };
    }
    const titles: TitleRecord[] = [];
    const kickers: Record<string, string> = {};
    for (const slot of activeHomepage.ramadan.thirtyDaySlots) {
      if (!slot.contentId) continue;
      const t = titlesById.get(slot.contentId);
      if (t) {
        titles.push(t);
        kickers[t.contentId] = slot.label || `Day ${slot.day}`;
      }
    }
    return { titles, kickers };
  }, [activeHomepage.ramadan, titlesById]);

  const lastTenNightsTitles = useMemo(() => {
    if (!activeHomepage.ramadan.enabled || !activeHomepage.ramadan.lastTenNightsEnabled) {
      return [];
    }
    return activeHomepage.ramadan.lastTenNightsTitleIds
      .map((id) => titlesById.get(id))
      .filter((t): t is TitleRecord => Boolean(t));
  }, [activeHomepage.ramadan, titlesById]);

  const eidTitles = useMemo(() => {
    if (!activeHomepage.ramadan.enabled || !activeHomepage.ramadan.eidEnabled) {
      return [];
    }
    return activeHomepage.ramadan.eidTitleIds
      .map((id) => titlesById.get(id))
      .filter((t): t is TitleRecord => Boolean(t));
  }, [activeHomepage.ramadan, titlesById]);

  // Configured 20 core collections — prioritize playable & visual artwork first within each rail
  const renderedCollections = useMemo(() => {
    const getVisualRank = (t: TitleRecord): number => {
      const hasCustom =
        t.artwork.thumbnail.mode === 'uploaded' ||
        t.artwork.thumbnail.mode === 'external' ||
        t.artwork.poster.mode === 'uploaded' ||
        t.artwork.poster.mode === 'external';
      if (hasCustom) return 3;
      if (isTitlePlayableInApp(t, activeCatalogue.sources, requireStrictApproval)) return 2;
      if (getArtworkFallbackVideoId(t)) return 1;
      return 0;
    };

    return activeHomepage.collections
      .filter((col) => col.enabled)
      .map((col) => {
        const orderedTitles: TitleRecord[] = [];
        const seen = new Set<string>();
        for (const id of col.titleIds) {
          const t = titlesById.get(id);
          if (t && !seen.has(id)) {
            seen.add(id);
            orderedTitles.push(t);
          }
        }
        // Also include any visible title mapped to this collection not yet in explicit order
        for (const t of activeCatalogue.titles) {
          if (
            !seen.has(t.contentId) &&
            (t.collectionIds.includes(col.collectionId) || t.collections.includes(col.label))
          ) {
            seen.add(t.contentId);
            orderedTitles.push(t);
          }
        }

        // Stable sort so real playable/visual thumbnails appear in the opening viewport of each rail
        const visualFirst = [...orderedTitles].sort(
          (a, b) => getVisualRank(b) - getVisualRank(a)
        );

        return {
          ...col,
          titles: visualFirst,
        };
      })
      .filter((col) => col.titles.length > 0);
  }, [
    activeHomepage.collections,
    activeCatalogue.titles,
    activeCatalogue.sources,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    titlesById,
  ]);

  // Top 10 Ranked row computed dynamically from active visible titles (zero hardcoded draft IDs)
  const topTenTitles = useMemo(() => {
    const scoreTitle = (t: TitleRecord): number => {
      let score = 0;
      const hasCustomPosterOrThumb =
        t.artwork.poster.mode === 'uploaded' ||
        t.artwork.poster.mode === 'external' ||
        t.artwork.thumbnail.mode === 'uploaded' ||
        t.artwork.thumbnail.mode === 'external';
      if (hasCustomPosterOrThumb) score += 100;
      if (isTitlePlayableInApp(t, activeCatalogue.sources, requireStrictApproval)) score += 50;
      if (getArtworkFallbackVideoId(t)) score += 25;
      if (t.editorialStatus === 'Approved') score += 10;
      if (t.isSeries) score += 5;
      return score;
    };

    return activeCatalogue.titles
      .filter((t) => !t.archived && t.editorialStatus !== 'On hold')
      .sort((a, b) => scoreTitle(b) - scoreTitle(a))
      .slice(0, 10);
  }, [
    activeCatalogue.titles,
    activeCatalogue.sources,
    requireStrictApproval,
    getArtworkFallbackVideoId,
  ]);

  if (isLoading) {
    return (
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-12 space-y-8">
        <div className="h-[52vh] rounded-[4px] bg-[#141414] animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="aspect-video rounded-[4px] bg-[#141414] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#F5F5F7]">Unable to load catalogue</h1>
        <p className="text-sm text-[#A1A1AA]">{loadError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] text-[#080808] text-sm font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  // Honest coming-soon home only if no titles are available in the active dataset (e.g., strict public build with 0 approved)
  if (activeCatalogue.titles.length === 0) {
    return <ComingSoonHome />;
  }

  const hasRamadanRows =
    ramadanThirtyDay.titles.length > 0 ||
    lastTenNightsTitles.length > 0 ||
    eidTitles.length > 0;

  return (
    <div className="pb-14">
      {heroSlides.length > 0 && (
        <Hero
          titles={heroSlides}
          customHeadline={activeHomepage.hero.customHeadline}
          customSynopsis={activeHomepage.hero.customSynopsis}
        />
      )}

      {/* Optional dismissible Ramadan seasonal editorial note (same dark/red palette, no fabricated lunar dates) */}
      {activeHomepage.ramadan.enabled &&
        hasRamadanRows &&
        !personal.dismissedRamadanBanner && (
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 pt-6 relative z-20">
            <div className="rounded-md bg-[#101012] border border-white/[0.08] px-5 py-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#E50914]">
                  Seasonal Curation
                </p>
                <p className="text-sm sm:text-base font-semibold text-[#F5F5F7]">
                  {activeHomepage.ramadan.bannerTitle}
                </p>
                <p className="text-xs sm:text-sm text-[#A1A1AA]">
                  {activeHomepage.ramadan.bannerSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={dismissRamadanBanner}
                aria-label="Dismiss seasonal banner"
                className="min-h-[40px] min-w-[40px] rounded-[4px] flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

      <div
        className={`relative z-20 space-y-2 ${
          heroSlides.length > 0 && !(activeHomepage.ramadan.enabled && hasRamadanRows && !personal.dismissedRamadanBanner)
            ? '-mt-10 sm:-mt-14'
            : 'mt-2'
        }`}
      >
        {continueWatchingTitles.length > 0 && (
          <ContentRail
            id="continue-watching"
            heading="Continue Watching"
            titles={continueWatchingTitles}
            layout="landscape"
            exploreHref="/my-list"
          />
        )}

        {externalContinueItems.length > 0 && (
          <section
            aria-labelledby="continue-watching-external-heading"
            className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-4 space-y-3"
          >
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2
                  id="continue-watching-external-heading"
                  className="text-lg sm:text-xl font-bold tracking-tight text-[#F5F5F7]"
                >
                  Continue Watching · YouTube Discovery
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  External · Unverified videos saved in your browser history
                </p>
              </div>
              <Link
                to="/my-list"
                className="text-xs font-medium text-[#A1A1AA] hover:text-white whitespace-nowrap"
              >
                Manage in My List
              </Link>
            </div>
            <div className="rail-scroll flex gap-3 sm:gap-4 overflow-x-auto pb-2">
              {externalContinueItems.map(({ entry, snapshot }) => (
                <Link
                  key={entry.key}
                  to={`/watch/yt/${encodeURIComponent(entry.videoId)}`}
                  state={{ video: snapshot }}
                  className="group w-[220px] sm:w-[250px] shrink-0 block space-y-1.5"
                >
                  <div className="relative aspect-video rounded-[4px] overflow-hidden bg-[#141414] ring-1 ring-white/[0.08] group-hover:ring-white/30 transition-all">
                    <img
                      src={snapshot.thumbnailUrl}
                      alt={snapshot.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <span className="w-10 h-10 rounded-full bg-white text-[#080808] flex items-center justify-center shadow-lg">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </span>
                    </span>
                    <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25">
                      <div
                        className="h-full bg-[#E50914]"
                        style={{ width: `${Math.min(100, entry.percentComplete)}%` }}
                      />
                    </div>
                  </div>
                  <div className="px-0.5 space-y-0.5">
                    <h3 dir="auto" className="text-[13px] font-medium text-[#E5E5E7] line-clamp-1">
                      {snapshot.title}
                    </h3>
                    <p className="text-[11px] text-[#A1A1AA] line-clamp-1">
                      External · {snapshot.channelTitle}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {ramadanThirtyDay.titles.length > 0 && (
          <ContentRail
            id="ramadan-30-day"
            heading="30-Day Ramadan Watchlist"
            subtitle="Manually curated daily viewing selections"
            titles={ramadanThirtyDay.titles}
            layout="landscape"
            kickersByContentId={ramadanThirtyDay.kickers}
          />
        )}

        {lastTenNightsTitles.length > 0 && (
          <ContentRail
            id="ramadan-last-ten"
            heading="Last Ten Nights"
            subtitle="Reflective selections for the final ten nights"
            titles={lastTenNightsTitles}
            layout="landscape"
          />
        )}

        {eidTitles.length > 0 && (
          <ContentRail
            id="ramadan-eid"
            heading="Eid Selections"
            titles={eidTitles}
            layout="landscape"
          />
        )}

        {renderedCollections.length === 0 && topTenTitles.length > 0 && (
          <TopTenRail titles={topTenTitles} />
        )}

        {renderedCollections.map((col, index) => (
          <Fragment key={col.collectionId}>
            <ContentRail
              id={`rail-${col.collectionId.toLowerCase()}`}
              heading={col.label}
              titles={col.titles}
              layout={col.layout}
              exploreHref={`/explore?collection=${encodeURIComponent(col.label)}`}
            />
            {index === 0 && topTenTitles.length > 0 && (
              <TopTenRail titles={topTenTitles} />
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
