import { useEffect, useState } from 'react';
import { Download, RefreshCw, WifiOff, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PWAPrompts() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedInstall, setDismissedInstall] = useState(false);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError() {
      // Service worker registration failure is non-fatal in preview iframes
    },
  });

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  return (
    <>
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#1A1A1A] border-b border-[#333333] px-4 sm:px-6 lg:px-12 py-2.5"
        >
          <div className="max-w-[1600px] mx-auto flex items-center gap-2.5 text-xs sm:text-sm text-[#F5F5F7]">
            <WifiOff className="w-4 h-4 text-[#A1A1AA] shrink-0" aria-hidden="true" />
            <span>
              You are offline. Cached Deenflix pages and your local My List remain available, but YouTube video playback requires an internet connection.
            </span>
          </div>
        </div>
      )}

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
              onClick={() => setNeedRefresh(false)}
              aria-label="Dismiss update notification"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[4px] text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateServiceWorker(true)}
              className="min-h-[38px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reload now
            </button>
          </div>
        </div>
      )}

      {installPrompt && !dismissedInstall && !needRefresh && (
        <div
          role="region"
          aria-label="Install Deenflix app"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 max-w-sm rounded-md bg-[#121215]/95 backdrop-blur-xl border border-white/15 p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#F5F5F7]">Install Deenflix</p>
              <p className="text-xs text-[#A1A1AA]">
                Add Deenflix to your home screen for quick access and offline catalogue browsing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDismissedInstall(true)}
              aria-label="Dismiss install prompt"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[4px] text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={handleInstallClick}
              className="min-h-[38px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Install app
            </button>
            <button
              type="button"
              onClick={() => setDismissedInstall(true)}
              className="min-h-[38px] px-3 rounded-[4px] bg-[#262626] hover:bg-[#333333] text-[#F5F5F7] text-xs font-medium"
            >
              Not now
            </button>
          </div>
        </div>
      )}
    </>
  );
}
