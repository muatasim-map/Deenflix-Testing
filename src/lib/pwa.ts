export const PWA_PREFS_STORAGE_KEY = 'deenflix_pwa_v1';
export const INSTALL_DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface PWAPreferences {
  installDismissedAt?: number;
}

export function loadPWAPreferences(storage?: Storage): PWAPreferences {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return {};
  try {
    const raw = store.getItem(PWA_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const rec = parsed as Record<string, unknown>;
    return {
      installDismissedAt:
        typeof rec.installDismissedAt === 'number' && Number.isFinite(rec.installDismissedAt)
          ? rec.installDismissedAt
          : undefined,
    };
  } catch {
    return {};
  }
}

export function saveInstallDismissedAt(timestampMs: number, storage?: Storage): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return false;
  try {
    const current = loadPWAPreferences(store);
    store.setItem(
      PWA_PREFS_STORAGE_KEY,
      JSON.stringify({ ...current, installDismissedAt: timestampMs })
    );
    return true;
  } catch {
    return false;
  }
}

export function isInstallPromptInCooldown(
  prefs: PWAPreferences,
  nowMs: number = Date.now()
): boolean {
  if (!prefs.installDismissedAt) return false;
  const elapsed = nowMs - prefs.installDismissedAt;
  return elapsed >= 0 && elapsed < INSTALL_DISMISS_COOLDOWN_MS;
}

export function detectIOSDevice(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0
): boolean {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return true;
  // iPadOS 13+ desktop-class Safari reports Macintosh / MacIntel with multi-touch
  if (platform === 'MacIntel' && maxTouchPoints > 1) return true;
  return false;
}

export function detectStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(mediaStandalone || iosStandalone);
}
