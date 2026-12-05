import { Download } from 'lucide-react';
import { usePWA } from '../context/PWAContext';

interface PWAInstallButtonProps {
  variant?: 'header' | 'footer';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstalled, isInstallable, isIOS, installApp, openIOSGuide } = usePWA();

  // Hide completely when already running in installed standalone PWA mode
  if (isInstalled) {
    return null;
  }

  // Only render when native install prompt is available OR on iOS Safari
  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void installApp();
    } else if (isIOS) {
      openIOSGuide();
    }
  };

  if (variant === 'footer') {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap inline-flex items-center gap-1.5 text-sm text-[#A1A1AA]"
      >
        <Download className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
        <span>{isIOS && !isInstallable ? 'Add to Home Screen' : 'Install App'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isIOS && !isInstallable ? 'Install Deenflix on iOS' : 'Install Deenflix app'}
      className="min-h-[38px] px-2.5 sm:px-3 rounded-[4px] bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-xs sm:text-[13px] font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
    >
      <Download className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
      <span className="hidden sm:inline">Install App</span>
      <span className="sm:hidden">Install</span>
    </button>
  );
}
