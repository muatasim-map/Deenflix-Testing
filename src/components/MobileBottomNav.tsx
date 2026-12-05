import { NavLink } from 'react-router-dom';
import { Bookmark, Compass, Home, Search } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';

const TABS = [
  { label: 'Home', to: '/', icon: Home, end: true },
  { label: 'Explore', to: '/explore', icon: Compass, end: false },
  { label: 'Search', to: '/search', icon: Search, end: false },
  { label: 'My List', to: '/my-list', icon: Bookmark, end: false },
];

export function MobileBottomNav() {
  const { personal } = useCatalogue();
  const savedCount = personal.watchlist.length + personal.externalWatchlist.length;

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#080808]/95 backdrop-blur-md border-t border-white/[0.1] pb-safe"
    >
      <div className="grid grid-cols-4 h-16">
        {TABS.map(({ label, to, icon: Icon, end }) => (
          <NavLink
            key={label}
            to={to}
            end={end}
            className={({ isActive }) =>
              `min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors active:scale-95 ${
                isActive ? 'text-[#F5F5F7]' : 'text-[#A1A1AA]'
              }`
            }
          >
            {({ isActive }) => (
              <div className="relative w-full h-full flex flex-col items-center justify-center gap-1">
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 w-7 h-[2px] rounded-full bg-[#E50914]"
                  />
                )}
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className={`w-5 h-5 ${isActive ? 'text-white' : 'text-current'}`}
                    aria-hidden="true"
                  />
                  {to === '/my-list' && savedCount > 0 && (
                    <span
                      aria-label={`${savedCount} saved`}
                      className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#E50914] text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
                    >
                      {savedCount > 99 ? '99+' : savedCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap">
                  {label}
                </span>
              </div>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
