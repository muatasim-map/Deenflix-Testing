import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  detectIOSDevice,
  detectStandaloneDisplay,
  isInstallPromptInCooldown,
  loadPWAPreferences,
  saveInstallDismissedAt,
} from '../lib/pwa';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAContextValue {
  isOnline: boolean;
  justReconnected: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isInstallable: boolean;
  installBannerEligible: boolean;
  iosGuideOpen: boolean;
  openIOSGuide: () => void;
  closeIOSGuide: () => void;
  installApp: () => Promise<boolean>;
  dismissInstallBanner: () => void;
  needRefresh: boolean;
  dismissRefresh: () => void;
  updateApp: () => Promise<void>;
  offlineReady: boolean;
  dismissOfflineReady: () => void;
}

const PWAContext = createContext<PWAContextValue | null>(null);

const SW_UPDATE_INTERVAL_MS = 60 * 60 * 1000; // Hourly check while open
const INSTALL_DWELL_MS = 10_000; // Avoid arrival popup on first page load

export function PWAProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);
  const [isInstalled, setIsInstalled] = useState(() => detectStandaloneDisplay());
  const [isIOS, setIsIOS] = useState(() => {
    if (typeof navigator === 'undefined') return false;
    return detectIOSDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  });
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(() =>
    isInstallPromptInCooldown(loadPWAPreferences())
  );
  const [dwellElapsed, setDwellElapsed] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const wasOfflineRef = useRef(!isOnline);
  const reconnectTimerRef = useRef<number | null>(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      registrationRef.current = registration;
    },
    onRegisterError() {
      // Service worker registration failure is non-fatal in preview iframes
    },
  });

  // Periodic & foreground-return update checks for installed standalone users
  useEffect(() => {
    const checkForUpdate = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      registrationRef.current?.update().catch(() => {
        // Ignore transient network errors during background update check
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
      }
    };

    const intervalId = window.setInterval(checkForUpdate, SW_UPDATE_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Auto-dismiss offline-ready toast after 4.5s
  useEffect(() => {
    if (!offlineReady) return;
    const timer = window.setTimeout(() => setOfflineReady(false), 4500);
    return () => window.clearTimeout(timer);
  }, [offlineReady, setOfflineReady]);

  // Dwell timer before showing any floating install prompt
  useEffect(() => {
    const timer = window.setTimeout(() => setDwellElapsed(true), INSTALL_DWELL_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // Connectivity, standalone media query, and install prompt events
  useEffect(() => {
    setIsInstalled(detectStandaloneDisplay());
    setIsIOS(
      detectIOSDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
    );

    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        setJustReconnected(true);
        if (reconnectTimerRef.current !== null) {
          window.clearTimeout(reconnectTimerRef.current);
        }
        reconnectTimerRef.current = window.setTimeout(() => {
          setJustReconnected(false);
        }, 3500);
      }
      wasOfflineRef.current = false;
    };

    const handleOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setJustReconnected(false);
    };

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setIosGuideOpen(false);
    };

    const standaloneMedia = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    standaloneMedia?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      standaloneMedia?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const installApp = useCallback(async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return true;
      }
      saveInstallDismissedAt(Date.now());
      setBannerDismissed(true);
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const dismissInstallBanner = useCallback(() => {
    saveInstallDismissedAt(Date.now());
    setBannerDismissed(true);
  }, []);

  const openIOSGuide = useCallback(() => setIosGuideOpen(true), []);
  const closeIOSGuide = useCallback(() => setIosGuideOpen(false), []);
  const dismissRefresh = useCallback(() => setNeedRefresh(false), [setNeedRefresh]);
  const dismissOfflineReady = useCallback(() => setOfflineReady(false), [setOfflineReady]);

  const updateApp = useCallback(async () => {
    await updateServiceWorker(true);
  }, [updateServiceWorker]);

  const isInstallable = Boolean(deferredPrompt && !isInstalled);
  const installBannerEligible = Boolean(
    isInstallable && dwellElapsed && !bannerDismissed && !needRefresh
  );

  const value = useMemo<PWAContextValue>(
    () => ({
      isOnline,
      justReconnected,
      isInstalled,
      isIOS,
      isInstallable,
      installBannerEligible,
      iosGuideOpen,
      openIOSGuide,
      closeIOSGuide,
      installApp,
      dismissInstallBanner,
      needRefresh,
      dismissRefresh,
      updateApp,
      offlineReady,
      dismissOfflineReady,
    }),
    [
      isOnline,
      justReconnected,
      isInstalled,
      isIOS,
      isInstallable,
      installBannerEligible,
      iosGuideOpen,
      openIOSGuide,
      closeIOSGuide,
      installApp,
      dismissInstallBanner,
      needRefresh,
      dismissRefresh,
      updateApp,
      offlineReady,
      dismissOfflineReady,
    ]
  );

  return <PWAContext.Provider value={value}>{children}</PWAContext.Provider>;
}

export function usePWA(): PWAContextValue {
  const ctx = useContext(PWAContext);
  if (!ctx) {
    throw new Error('usePWA must be used inside a PWAProvider.');
  }
  return ctx;
}
