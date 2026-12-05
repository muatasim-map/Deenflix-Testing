import { Link } from 'react-router-dom';
import { Bookmark, Eye, Film, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';

const EIGHT_PILLARS = [
  'Series',
  'Movies & Short Films',
  'TV Shows',
  'Documentaries',
  'Anime & Animation',
  'Cinematic Stories',
  'Intellectual Islam',
  'Podcasts & Specials',
];

export function ComingSoonHome() {
  const { studioEnabled, studioCatalogue, setViewMode } = useCatalogue();
  const draftCount = studioCatalogue?.titles.length ?? 0;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-12 py-12 sm:py-20">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E50914]">
          Public Library · Editorial Verification In Progress
        </p>

        <h1 className="mt-4 text-3xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight text-[#F5F5F7] leading-[1.08] text-balance">
          Meaningful Islamic streaming, curated with care.
        </h1>

        <p className="mt-5 text-base sm:text-lg text-[#A1A1AA] leading-relaxed max-w-2xl">
          Deenflix only publishes titles after manual verification of source rights, official YouTube embeddability, metadata accuracy, and religious content advisories. No titles have been approved for public release in this build yet.
        </p>

        {/* Actions */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {studioEnabled ? (
            <>
              <Link
                to="/studio"
                className="min-h-[48px] px-6 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] font-bold text-sm sm:text-base inline-flex items-center gap-2 transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                <span>Open Deenflix Studio</span>
              </Link>
              <button
                type="button"
                onClick={() => setViewMode('draft-preview')}
                className="min-h-[48px] px-6 rounded-[4px] bg-[#141416] hover:bg-[#202026] border border-white/15 text-[#F5F5F7] font-semibold text-sm sm:text-base inline-flex items-center gap-2 transition-colors"
              >
                <Eye className="w-4 h-4 text-[#E50914]" aria-hidden="true" />
                <span>
                  Preview Draft Catalogue{draftCount > 0 ? ` (${draftCount} titles)` : ''}
                </span>
              </button>
            </>
          ) : (
            <Link
              to="/my-list"
              className="min-h-[48px] px-6 rounded-[4px] bg-[#141416] hover:bg-[#202026] border border-white/15 text-[#F5F5F7] font-semibold text-sm inline-flex items-center gap-2 transition-colors"
            >
              <Bookmark className="w-4 h-4" aria-hidden="true" />
              <span>Open My List</span>
            </Link>
          )}
        </div>
      </div>

      {/* Editorial Principles & Taxonomy Preview */}
      <div className="mt-14 pt-10 border-t border-white/[0.08] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        <div className="lg:col-span-5 space-y-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#E50914] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-[#F5F5F7]">
                Verified before public playback
              </h2>
              <p className="mt-1 text-sm text-[#A1A1AA] leading-relaxed">
                Every title and episode is reviewed individually for authorized YouTube embedding, clear attribution, and transparent advisories before entering the public catalogue.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Film className="w-5 h-5 text-[#A1A1AA] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-[#F5F5F7]">
                Calm, purposeful viewing
              </h2>
              <p className="mt-1 text-sm text-[#A1A1AA] leading-relaxed">
                No autoplay trailers, no endless auto-advancing feeds, and no tracking accounts. Your watchlist and watch progress stay locally on your device.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A1A1AA] mb-4">
            Curated Browsing Categories
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {EIGHT_PILLARS.map((cat) => (
              <Link
                key={cat}
                to={`/explore?category=${encodeURIComponent(cat)}`}
                className="min-h-[68px] p-3.5 rounded-md bg-[#101012] hover:bg-[#18181D] border border-white/[0.08] hover:border-white/20 flex items-end transition-colors"
              >
                <span className="text-sm font-semibold text-[#F5F5F7] leading-snug">
                  {cat}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
