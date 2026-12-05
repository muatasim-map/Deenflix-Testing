import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bookmark, Search, SlidersHorizontal, X } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { BrandLogo } from './BrandLogo';

const PRIMARY_NAV = [
  { label: 'Home', to: '/' },
  { label: 'Series', to: '/explore?category=Series' },
  { label: 'Movies', to: '/explore?category=Movies+%26+Short+Films' },
  { label: 'TV Shows', to: '/explore?category=TV+Shows' },
  { label: 'Documentaries', to: '/explore?category=Documentaries' },
  { label: 'Explore', to: '/explore' },
];

export function Header() {
  const { studioEnabled, personal } = useCatalogue();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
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

  const isNavItemActive = (to: string): boolean => {
    if (to === '/') return location.pathname === '/';
    const [pathPart, queryPart] = to.split('?');
    if (location.pathname !== pathPart) return false;
    if (!queryPart) return location.search === '';
    return location.search === `?${queryPart}`;
  };

  const handleInlineSearchChange = (value: string) => {
    setSearchDraft(value);
    if (value.trim()) {
      navigate(`/search?q=${encodeURIComponent(value)}`, {
        replace: location.pathname === '/search',
      });
    } else if (location.pathname === '/search') {
      navigate('/search', { replace: true });
    }
  };

  const handleInlineSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setSearchOpen(false);
      setSearchDraft('');
    } else if (e.key === 'Enter' && searchDraft.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchDraft.trim())}`);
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
        className={`sticky top-0 z-40 transition-colors duration-300 border-b ${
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
            {/* Netflix-style inline quick search on desktop; dedicated search route on mobile */}
            <div className="hidden sm:flex items-center">
              {searchOpen || location.pathname === '/search' ? (
                <div className="flex items-center h-9 px-2.5 rounded-[4px] bg-[#080808]/90 border border-white/40 transition-all w-52 lg:w-64">
                  <Search className="w-4 h-4 text-[#D4D4D8] shrink-0" aria-hidden="true" />
                  <label htmlFor="header-inline-search" className="sr-only">
                    Quick search Deenflix
                  </label>
                  <input
                    ref={searchInputRef}
                    id="header-inline-search"
                    type="text"
                    dir="auto"
                    value={searchDraft}
                    onChange={(e) => handleInlineSearchChange(e.target.value)}
                    onKeyDown={handleInlineSearchKeyDown}
                    onBlur={() => {
                      if (!searchDraft.trim() && location.pathname !== '/search') {
                        setSearchOpen(false);
                      }
                    }}
                    placeholder="Titles, speakers, genres..."
                    className="w-full bg-transparent px-2 text-xs sm:text-sm text-white placeholder:text-[#71717A] focus:outline-none"
                  />
                  {(searchDraft || location.pathname !== '/search') && (
                    <button
                      type="button"
                      onClick={() => {
                        if (searchDraft) {
                          handleInlineSearchChange('');
                          searchInputRef.current?.focus();
                        } else {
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
              {personal.watchlist.length > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E50914] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {personal.watchlist.length}
                </span>
              )}
            </NavLink>

            {studioEnabled && (
              <Link
                to="/studio"
                className="min-h-[36px] px-3 rounded-[4px] border border-white/15 bg-[#141414]/85 hover:bg-[#262626] text-xs sm:text-[13px] font-medium text-[#F5F5F7] flex items-center gap-1.5 transition-colors whitespace-nowrap"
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
