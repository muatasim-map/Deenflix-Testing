import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Info,
  Play,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { useTitlePreview } from '../context/TitlePreviewContext';
import { isTitlePlayableInApp } from '../lib/catalogueAdapter';
import { getTitleDurationLabel, searchAndFilterTitles } from '../lib/search';
import { ArtworkImage } from './ArtworkImage';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

const PRIMARY_NAV = [
  { label: 'Home', to: '/' },
  { label: 'Series', to: '/explore?category=Series' },
  { label: 'Movies', to: '/explore?category=Movies+%26+Short+Films' },
  { label: 'TV Shows', to: '/explore?category=TV+Shows' },
  { label: 'Documentaries', to: '/explore?category=Documentaries' },
  { label: 'Explore', to: '/explore' },
];

export function Header() {
  const {
    studioEnabled,
    personal,
    activeCatalogue,
    requireStrictApproval,
    getArtworkFallbackVideoId,
    getSecondaryArtworkVideoId,
  } = useCatalogue();
  const { openPreview } = useTitlePreview();

  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const isOnSearchRoute = location.pathname === '/search';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setDropdownOpen(false);
    setHighlightedIndex(-1);
    if (location.pathname === '/search') {
      const q = new URLSearchParams(location.search).get('q') ?? '';
      setSearchDraft(q);
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
        setHighlightedIndex(-1);
        if (!searchDraft.trim() && !isOnSearchRoute) {
          setSearchOpen(false);
        }
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [searchDraft, isOnSearchRoute]);

  const liveMatches = useMemo(() => {
    if (isOnSearchRoute || !searchDraft.trim()) return [];
    return searchAndFilterTitles(activeCatalogue.titles, { query: searchDraft });
  }, [isOnSearchRoute, searchDraft, activeCatalogue.titles]);

  const topMatches = liveMatches.slice(0, 6);
  const showPopover =
    searchOpen && !isOnSearchRoute && dropdownOpen && searchDraft.trim().length > 0;

  const closePopover = () => {
    setDropdownOpen(false);
    setHighlightedIndex(-1);
  };

  const isNavItemActive = (to: string): boolean => {
    if (to === '/') return location.pathname === '/';
    const [pathPart, queryPart] = to.split('?');
    if (location.pathname !== pathPart) return false;
    if (!queryPart) return location.search === '';
    return location.search === `?${queryPart}`;
  };

  const handleInlineSearchChange = (value: string) => {
    setSearchDraft(value);
    setHighlightedIndex(-1);
    if (isOnSearchRoute) {
      if (value.trim()) {
        navigate(`/search?q=${encodeURIComponent(value)}`, { replace: true });
      } else {
        navigate('/search', { replace: true });
      }
      return;
    }
    setDropdownOpen(Boolean(value.trim()));
  };

  const handleInlineSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      closePopover();
      if (!searchDraft.trim()) {
        setSearchOpen(false);
      }
      return;
    }

    if (e.key === 'ArrowDown' && showPopover && topMatches.length > 0) {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % topMatches.length);
      return;
    }

    if (e.key === 'ArrowUp' && showPopover && topMatches.length > 0) {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev <= 0 ? topMatches.length - 1 : prev - 1));
      return;
    }

    if (e.key === 'Enter') {
      if (showPopover && highlightedIndex >= 0 && topMatches[highlightedIndex]) {
        e.preventDefault();
        const picked = topMatches[highlightedIndex];
        closePopover();
        navigate(`/title/${encodeURIComponent(picked.slug)}`);
        return;
      }
      if (searchDraft.trim()) {
        closePopover();
        navigate(`/search?q=${encodeURIComponent(searchDraft.trim())}&discover=1`);
      }
    }
  };

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-lg focus:bg-[#F5F5F7] focus:text-[#080808] focus:font-semibold"
      >
        Skip to main content
      </a>

      <header
        className={`sticky top-0 z-40 pt-safe transition-colors duration-300 border-b ${
          scrolled
            ? 'bg-[#080808]/95 backdrop-blur-xl border-white/[0.08]'
            : 'bg-gradient-to-b from-[#080808]/90 via-[#080808]/55 to-transparent border-transparent'
        }`}
      >
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 h-14 md:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 lg:gap-8 min-w-0">
            <Link
              to="/"
              aria-label="Deenflix Home"
              className="min-h-[44px] flex items-center shrink-0"
            >
              <BrandLogo />
            </Link>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1 lg:gap-1.5">
              {PRIMARY_NAV.map((item) => {
                const active = isNavItemActive(item.to);
                return (
                  <Link
                    key={item.label}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={`min-h-[44px] px-2.5 lg:px-3 flex items-center text-[13px] lg:text-sm whitespace-nowrap transition-colors relative ${
                      active
                        ? 'text-white font-semibold'
                        : 'text-[#D4D4D8]/85 hover:text-white font-medium'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-2 left-2.5 right-2.5 h-[2px] bg-[#E50914] rounded-full"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Desktop live quick-search dropdown (never interrupts browsing while typing) */}
            <div ref={searchContainerRef} className="hidden sm:flex items-center relative">
              {searchOpen || isOnSearchRoute ? (
                <div className="flex items-center h-9 px-2.5 rounded-[4px] bg-[#080808]/95 border border-white/40 transition-all w-56 lg:w-72">
                  <Search className="w-4 h-4 text-[#D4D4D8] shrink-0" aria-hidden="true" />
                  <label htmlFor="header-inline-search" className="sr-only">
                    Quick search Deenflix
                  </label>
                  <input
                    ref={searchInputRef}
                    id="header-inline-search"
                    type="text"
                    dir="auto"
                    role="combobox"
                    aria-expanded={showPopover}
                    aria-controls="header-quick-search-list"
                    aria-autocomplete="list"
                    value={searchDraft}
                    onFocus={() => {
                      if (!isOnSearchRoute && searchDraft.trim()) {
                        setDropdownOpen(true);
                      }
                    }}
                    onChange={(e) => handleInlineSearchChange(e.target.value)}
                    onKeyDown={handleInlineSearchKeyDown}
                    placeholder="Titles, speakers, genres..."
                    className="w-full bg-transparent px-2 text-xs sm:text-sm text-white placeholder:text-[#71717A] focus:outline-none"
                  />
                  {(searchDraft || !isOnSearchRoute) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (searchDraft) {
                          handleInlineSearchChange('');
                          searchInputRef.current?.focus();
                        } else {
                          closePopover();
                          setSearchOpen(false);
                        }
                      }}
                      aria-label="Clear search"
                      className="text-[#A1A1AA] hover:text-white p-0.5"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search catalogue"
                  className="min-h-[40px] min-w-[40px] px-2 rounded-md flex items-center justify-center text-[#E5E5E7] hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Search className="w-5 h-5" aria-hidden="true" />
                </button>
              )}

              {showPopover && (
                <div
                  id="header-quick-search-list"
                  role="listbox"
                  aria-label="Quick search results"
                  className="absolute right-0 top-[calc(100%+8px)] w-[360px] lg:w-[440px] rounded-[6px] bg-[#141416] border border-white/[0.12] shadow-[0_24px_60px_rgba(0,0,0,0.95)] overflow-hidden z-50"
                >
                  <div className="px-3.5 py-2 border-b border-white/[0.06] flex items-center justify-between text-[11px] font-semibold text-[#A1A1AA]">
                    <span>Top Matches</span>
                    <span className="tabular-nums">
                      {liveMatches.length} {liveMatches.length === 1 ? 'result' : 'results'}
                    </span>
                  </div>

                  {topMatches.length === 0 ? (
                    <div className="p-5 text-center space-y-3">
                      <p className="text-xs sm:text-sm text-[#A1A1AA]">
                        No matches for “{searchDraft.trim()}” in Deenflix
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Link
                          to={`/search?q=${encodeURIComponent(searchDraft.trim())}&discover=1`}
                          onClick={closePopover}
                          className="inline-flex items-center justify-center min-h-[34px] px-3.5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-xs font-semibold text-[#080808] transition-colors"
                        >
                          Discover on YouTube
                        </Link>
                        <Link
                          to="/explore"
                          onClick={closePopover}
                          className="inline-flex items-center justify-center min-h-[34px] px-3.5 rounded-[4px] bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F5F5F7] transition-colors"
                        >
                          Browse Explore
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="divide-y divide-white/[0.05] max-h-[380px] overflow-y-auto">
                        {topMatches.map((title, idx) => {
                          const playable = isTitlePlayableInApp(
                            title,
                            activeCatalogue.sources,
                            requireStrictApproval
                          );
                          const fallbackVideoId = getArtworkFallbackVideoId(title);
                          const secondaryFallbackVideoId =
                            getSecondaryArtworkVideoId(title);
                          const isHighlighted = idx === highlightedIndex;
                          const metaText = [
                            title.browseCategory,
                            title.durationMinutes && title.durationMinutes > 0
                              ? getTitleDurationLabel(title.durationMinutes)
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ');

                          return (
                            <div
                              key={title.contentId}
                              role="option"
                              aria-selected={isHighlighted}
                              onMouseEnter={() => setHighlightedIndex(idx)}
                              className={`flex items-center gap-3 px-3 py-2.5 transition-colors ${
                                isHighlighted ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                              }`}
                            >
                              <Link
                                to={`/title/${encodeURIComponent(title.slug)}`}
                                onClick={closePopover}
                                className="flex items-center gap-3 flex-1 min-w-0"
                              >
                                <div className="w-20 shrink-0 rounded-[3px] overflow-hidden bg-[#0D0D0F] ring-1 ring-white/[0.08]">
                                  <ArtworkImage
                                    slot="thumbnail"
                                    title={title.displayTitle}
                                    config={title.artwork.thumbnail}
                                    fallbackVideoId={fallbackVideoId}
                                    secondaryFallbackVideoId={secondaryFallbackVideoId}
                                    alt={title.displayTitle}
                                  />
                                </div>
                                <div className="min-w-0 space-y-0.5">
                                  <p
                                    dir="auto"
                                    className="text-[13px] font-semibold text-[#F5F5F7] line-clamp-1"
                                  >
                                    {title.displayTitle}
                                  </p>
                                  <p className="text-[11px] text-[#A1A1AA] line-clamp-1 tabular-nums">
                                    {metaText}
                                  </p>
                                </div>
                              </Link>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {playable && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      closePopover();
                                      navigate(`/watch/${encodeURIComponent(title.slug)}`);
                                    }}
                                    aria-label={`Play ${title.displayTitle}`}
                                    title="Play"
                                    className="w-8 h-8 rounded-full bg-white hover:bg-[#E5E5E7] text-[#080808] flex items-center justify-center shadow transition-transform active:scale-95"
                                  >
                                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    closePopover();
                                    openPreview(title.contentId);
                                  }}
                                  aria-label={`Quick preview ${title.displayTitle}`}
                                  title="Quick preview"
                                  className="w-8 h-8 rounded-full bg-[#242428] hover:bg-[#323238] border border-white/25 hover:border-white text-[#F5F5F7] flex items-center justify-center transition-colors"
                                >
                                  <Info className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const q = searchDraft.trim();
                          closePopover();
                          navigate(`/search?q=${encodeURIComponent(q)}&discover=1`);
                        }}
                        className="w-full px-3.5 py-2.5 bg-[#101012] hover:bg-[#1B1B20] border-t border-white/[0.08] flex items-center justify-between text-xs font-semibold text-[#F5F5F7] transition-colors"
                      >
                        <span className="truncate">
                          View all {liveMatches.length} results for “{searchDraft.trim()}”
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <NavLink
              to="/search"
              aria-label="Search catalogue"
              className={({ isActive }) =>
                `sm:hidden min-h-[40px] min-w-[40px] rounded-md flex items-center justify-center transition-colors ${
                  isActive ? 'text-white bg-white/15' : 'text-[#E5E5E7] hover:text-white'
                }`
              }
            >
              <Search className="w-5 h-5" aria-hidden="true" />
            </NavLink>

            <NavLink
              to="/my-list"
              aria-label="My List"
              className={({ isActive }) =>
                `hidden md:flex min-h-[40px] min-w-[40px] px-2.5 rounded-md items-center justify-center gap-1.5 text-[13px] lg:text-sm transition-colors ${
                  isActive
                    ? 'text-white bg-white/15 font-semibold'
                    : 'text-[#E5E5E7] hover:text-white hover:bg-white/10 font-medium'
                }`
              }
            >
              <Bookmark className="w-4 h-4" aria-hidden="true" />
              <span className="hidden lg:inline">My List</span>
              {personal.watchlist.length + personal.externalWatchlist.length > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E50914] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {personal.watchlist.length + personal.externalWatchlist.length}
                </span>
              )}
            </NavLink>

            <PWAInstallButton variant="header" />

            {studioEnabled && (
              <Link
                to="/studio"
                className="min-h-[38px] px-2.5 rounded-[4px] text-[13px] font-medium text-[#A1A1AA] hover:text-white hover:bg-white/10 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
                <span>Studio</span>
              </Link>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
