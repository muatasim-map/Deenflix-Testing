import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PWAPrompts } from './components/PWAPrompts';
import { TitlePreviewModal } from './components/TitlePreviewModal';
import { CatalogueProvider } from './context/CatalogueContext';
import { PWAProvider } from './context/PWAContext';
import { TitlePreviewProvider } from './context/TitlePreviewContext';
import { ExplorePage } from './pages/ExplorePage';
import { ExternalWatchPage } from './pages/ExternalWatchPage';
import { HomePage } from './pages/HomePage';
import { MyListPage } from './pages/MyListPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SearchPage } from './pages/SearchPage';
import { TitleDetailsPage } from './pages/TitleDetailsPage';
import { WatchPage } from './pages/WatchPage';

const StudioPage =
  import.meta.env.VITE_ENABLE_STUDIO !== 'false'
    ? lazy(() => import('./studio/StudioPage'))
    : null;

function PublicLayout() {
  return (
    <div className="min-h-dvh flex flex-col bg-[#080808] text-[#F5F5F7]">
      <Header />
      <PWAPrompts />
      <main id="main-content" className="flex-1 mb-mobile-nav">
        <Outlet />
      </main>
      <Footer />
      <MobileBottomNav />
      <TitlePreviewModal />
    </div>
  );
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#080808] text-[#F5F5F7] flex items-center justify-center p-6">
          <div className="max-w-md text-center space-y-4">
            <h1 className="text-2xl font-bold">Something went wrong</h1>
            <p className="text-sm text-[#A1A1AA]">
              {this.state.message || 'An unexpected interface error occurred.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="min-h-[44px] px-5 rounded-[4px] bg-[#F5F5F7] text-[#080808] text-sm font-semibold"
            >
              Reload Deenflix
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <PWAProvider>
        <CatalogueProvider>
          <TitlePreviewProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/title/:slug" element={<TitleDetailsPage />} />
                <Route path="/watch/yt/:videoId" element={<ExternalWatchPage />} />
                <Route path="/watch/:slug" element={<WatchPage />} />
                <Route path="/my-list" element={<MyListPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>

              {StudioPage && (
                <Route
                  path="/studio/*"
                  element={
                    <Suspense
                      fallback={
                        <div className="min-h-screen bg-[#080808] text-[#A1A1AA] flex items-center justify-center text-sm">
                          Loading Deenflix Studio...
                        </div>
                      }
                    >
                      <StudioPage />
                    </Suspense>
                  }
                />
              )}
            </Routes>
          </BrowserRouter>
        </TitlePreviewProvider>
      </CatalogueProvider>
      </PWAProvider>
    </ErrorBoundary>
  );
}
