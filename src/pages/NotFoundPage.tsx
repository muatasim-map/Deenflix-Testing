import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/seo';

export function NotFoundPage() {
  usePageMeta('Page Not Found');
  return (
    <div className="max-w-xl mx-auto px-4 py-24 sm:py-32 text-center space-y-4">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E50914]">404</p>
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F5F5F7] text-balance">
        Page not found
      </h1>
      <p className="text-sm sm:text-base text-[#A1A1AA] max-w-md mx-auto">
        The page you requested does not exist or may have moved.
      </p>
      <div className="pt-3 flex items-center justify-center gap-3">
        <Link
          to="/"
          className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-bold inline-flex items-center transition-colors"
        >
          Back to Home
        </Link>
        <Link
          to="/explore"
          className="min-h-[44px] px-5 rounded-[4px] bg-[#141416] hover:bg-[#202026] border border-white/15 text-[#F5F5F7] text-sm font-semibold inline-flex items-center transition-colors"
        >
          Explore
        </Link>
      </div>
    </div>
  );
}
