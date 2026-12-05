import { useEffect } from 'react';
import {
  CheckCircle2,
  Download,
  PlusSquare,
  RefreshCw,
  Share,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { usePWA } from '../context/PWAContext';

export function PWAPrompts() {
  const {
    isOnline,
    justReconnected,
    installBannerEligible,
    iosGuideOpen,
    closeIOSGuide,
    installApp,
    dismissInstallBanner,
    needRefresh,
    dismissRefresh,
    updateApp,
    offlineReady,
    dismissOfflineReady,
  } = usePWA();

  useEffect(() => {
    if (!iosGuideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeIOSGuide();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [iosGuideOpen, closeIOSGuide]);

  return (
    <>
      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#141416] border-b border-white/[0.1] px-4 sm:px-6 lg:px-12 py-2.5"
        >
          <div className="max-w-[1600px] mx-auto flex items-center gap-2.5 text-xs sm:text-sm text-[#F5F5F7]">
            <WifiOff className="w-4 h-4 text-[#E50914] shrink-0" aria-hidden="true" />
            <span>
              You are offline. Cached Deenflix catalogue pages and your local My List remain available; YouTube playback requires an internet connection.
            </span>
          </div>
        </div>
      )}

      {/* Back Online Recovery Notice */}
      {justReconnected && isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-4 z-50 rounded-md bg-[#121215]/95 backdrop-blur-xl border border-white/15 px-3.5 py-2.5 shadow-2xl flex items-center gap-2 text-xs font-medium text-[#F5F5F7]"
        >
          <Wifi className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Back online — YouTube playback and Discovery restored</span>
        </div>
      )}

      {/* Offline-Ready Toast (auto-dismissed) */}
      {offlineReady && !needRefresh && isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 max-w-sm rounded-md bg-[#121215]/95 backdrop-blur-xl border border-white/15 px-4 py-3 shadow-2xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <p className="text-xs font-medium text-[#F5F5F7]">
              Deenflix is cached for offline catalogue browsing.
            </p>
          </div>
          <button
            type="button"
            onClick={dismissOfflineReady}
            aria-label="Dismiss offline ready notice"
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-[4px] text-[#A1A1AA] hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* App Update Available Prompt */}
      {needRefresh && (
        <div
          role="alert"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 max-w-sm rounded-md bg-[#121215]/95 backdrop-blur-xl border border-white/15 p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#F5F5F7]">App update available</p>
              <p className="text-xs text-[#A1A1AA]">
                Reload to get the latest Deenflix catalogue and interface improvements.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissRefresh}
              aria-label="Dismiss update notification"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[4px] text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void updateApp()}
              className="min-h-[38px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reload now</span>
            </button>
          </div>
        </div>
      )}

      {/* Delayed Non-Intrusive Install Prompt (respects dwell & 7-day dismissal cooldown) */}
      {installBannerEligible && (
        <div
          role="region"
          aria-label="Install Deenflix app"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 max-w-sm rounded-md bg-[#121215]/95 backdrop-blur-xl border border-white/15 p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#F5F5F7]">Install Deenflix</p>
              <p className="text-xs text-[#A1A1AA]">
                Launch fullscreen from your home screen with offline catalogue browsing and quick shortcuts.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissInstallBanner}
              aria-label="Dismiss install prompt"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[4px] text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void installApp()}
              className="min-h-[38px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Install App</span>
            </button>
            <button
              type="button"
              onClick={dismissInstallBanner}
              className="min-h-[38px] px-3 rounded-[4px] bg-[#262626] hover:bg-[#333333] text-[#F5F5F7] text-xs font-medium whitespace-nowrap"
            >
              Not now
            </button>
          </div>
        </div>
      )}

      {/* iOS Safari Add-to-Home-Screen Guided Modal */}
      {iosGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-guide-title"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeIOSGuide();
          }}
        >
          <div className="w-full max-w-md rounded-xl bg-[#141416] border border-white/15 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="ios-install-guide-title"
                  className="text-base sm:text-lg font-bold text-[#F5F5F7]"
                >
                  Install Deenflix on iPhone or iPad
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Safari installs web apps directly from the Share menu for a fullscreen app experience.
                </p>
              </div>
              <button
                type="button"
                onClick={closeIOSGuide}
                aria-label="Close iOS install instructions"
                className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 rounded-[4px] flex items-center justify-center text-[#A1A1AA] hover:text-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <ol className="space-y-3 text-xs sm:text-sm text-[#E4E4E7]">
              <li className="flex items-start gap-3 rounded-lg bg-[#101012] border border-white/[0.08] p-3">
                <span className="w-7 h-7 rounded-md bg-white/10 text-[#F5F5F7] flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-white">1. Tap the Share button</p>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Look for the Share icon at the bottom (iPhone) or top toolbar (iPad) of Safari.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-lg bg-[#101012] border border-white/[0.08] p-3">
                <span className="w-7 h-7 rounded-md bg-white/10 text-[#F5F5F7] flex items-center justify-center shrink-0">
                  <PlusSquare className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold text-white">2. Select “Add to Home Screen”</p>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Scroll down in the Share sheet, tap Add to Home Screen, then confirm by tapping Add.
                  </p>
                </div>
              </li>
            </ol>

            <button
              type="button"
              onClick={closeIOSGuide}
              className="w-full min-h-[44px] rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-bold transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
