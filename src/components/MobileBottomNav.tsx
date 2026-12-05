import { NavLink } from 'react-router-dom';
import { Bookmark, Compass, Home, Search } from 'lucide-react';

const TABS = [
  { label: 'Home', to: '/', icon: Home, end: true },
  { label: 'Explore', to: '/explore', icon: Compass, end: false },
  { label: 'Search', to: '/search', icon: Search, end: false },
  { label: 'My List', to: '/my-list', icon: Bookmark, end: false },
];

export function MobileBottomNav() {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#080808]/95 backdrop-blur-md border-t border-[#262626] pb-safe"
    >
      <div className="grid grid-cols-4 h-16">
        {TABS.map(({ label, to, icon: Icon, end }) => (
          <NavLink
            key={label}
            to={to}
            end={end}
            className={({ isActive }) =>
              `min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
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
                <Icon
                  className={`w-5 h-5 ${isActive ? 'text-white' : 'text-current'}`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-medium leading-none tracking-tight">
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
