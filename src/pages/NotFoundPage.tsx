import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/seo';

export function NotFoundPage() {
  usePageMeta('Page Not Found');
  return (
    <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E50914]">404</p>
      <h1 className="text-3xl font-extrabold text-[#F5F5F7]">Page not found</h1>
      <p className="text-sm text-[#A1A1AA]">
        The page you requested does not exist or may have moved.
      </p>
      <div className="pt-2 flex items-center justify-center gap-3">
        <Link
          to="/"
          className="min-h-[44px] px-5 rounded-lg bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-semibold inline-flex items-center"
        >
          Back to Home
        </Link>
        <Link
          to="/explore"
          className="min-h-[44px] px-5 rounded-lg bg-[#262626] hover:bg-[#333333] text-[#F5F5F7] text-sm font-semibold inline-flex items-center"
        >
          Explore
        </Link>
      </div>
    </div>
  );
}
