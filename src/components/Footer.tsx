import { Link } from 'react-router-dom';
import { useCatalogue } from '../context/CatalogueContext';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  const { studioEnabled } = useCatalogue();

  return (
    <footer className="mt-16 border-t border-[#1E1E1E] bg-[#080808]">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <BrandLogo />
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-5 text-sm text-[#A1A1AA]">
            <Link to="/" className="hover:text-[#F5F5F7] transition-colors">
              Home
            </Link>
            <Link to="/explore" className="hover:text-[#F5F5F7] transition-colors">
              Explore
            </Link>
            <Link to="/search" className="hover:text-[#F5F5F7] transition-colors">
              Search
            </Link>
            <Link to="/my-list" className="hover:text-[#F5F5F7] transition-colors">
              My List
            </Link>
            {studioEnabled && (
              <Link to="/studio" className="hover:text-[#F5F5F7] transition-colors">
                Local Studio
              </Link>
            )}
          </nav>
        </div>

        <p className="text-xs text-[#71717A] leading-relaxed max-w-3xl">
          Deenflix streams verified titles via the official YouTube embedded player and preserves original creator attribution. Watchlists and watch progress are stored locally in your browser without cloud accounts.
        </p>
      </div>
    </footer>
  );
}
