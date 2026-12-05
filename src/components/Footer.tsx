import { Link } from 'react-router-dom';
import { useCatalogue } from '../context/CatalogueContext';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

export function Footer() {
  const { studioEnabled } = useCatalogue();

  return (
    <footer className="mt-20 border-t border-white/[0.08] bg-[#080808]">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <BrandLogo />
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-5 text-sm text-[#A1A1AA]">
            <Link to="/" className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap">
              Home
            </Link>
            <Link to="/explore" className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap">
              Explore
            </Link>
            <Link to="/search" className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap">
              Search
            </Link>
            <Link to="/my-list" className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap">
              My List
            </Link>
            {studioEnabled && (
              <Link to="/studio" className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap">
                Local Studio
              </Link>
            )}
            <PWAInstallButton variant="footer" />
          </nav>
        </div>

        <p className="text-xs text-[#71717A] leading-relaxed max-w-2xl">
          Deenflix streams verified titles via the official YouTube embedded player and preserves original creator attribution. Watchlists and watch progress are stored locally in your browser without cloud accounts.
        </p>
      </div>
    </footer>
  );
}
