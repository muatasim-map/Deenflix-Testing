import { useMemo, useState } from 'react';
import { useCatalogue } from '../context/CatalogueContext';
import { resolveActiveArtwork } from '../lib/artworkResolver';
import type { ArtworkSlotConfig, ArtworkSlotKey } from '../types/catalogue';

interface ArtworkImageProps {
  slot: ArtworkSlotKey;
  title: string;
  subtitle?: string;
  config?: ArtworkSlotConfig;
  fallbackVideoId?: string | null;
  secondaryFallbackVideoId?: string | null;
  className?: string;
  priority?: boolean;
  /** Explicit ratio override; defaults to 2:3 for poster and 16:9 for others */
  aspectClass?: string;
  alt?: string;
}

/**
 * Computes a deterministic, restrained cinema lighting tone strictly within the V2
 * dark-neutral & crimson palette so editorial fallback title cards feel curated and distinct
 * without breaking the Netflix/Apple TV black-and-red design system.
 */
function getEditorialSurfaceTone(seedText: string): {
  bgStyle: string;
  accentOpacity: string;
  align: 'center' | 'left';
} {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  const variant = hash % 4;
  switch (variant) {
    case 0:
      return {
        bgStyle:
          'radial-gradient(110% 85% at 15% 15%, rgba(229,9,20,0.16) 0%, rgba(20,20,22,0.96) 55%, #0B0B0C 100%)',
        accentOpacity: 'bg-[#E50914]',
        align: 'left',
      };
    case 1:
      return {
        bgStyle:
          'radial-gradient(100% 90% at 85% 20%, rgba(245,245,247,0.09) 0%, rgba(22,22,25,0.96) 52%, #0A0A0B 100%)',
        accentOpacity: 'bg-[#E50914]/85',
        align: 'center',
      };
    case 2:
      return {
        bgStyle:
          'radial-gradient(120% 80% at 50% 0%, rgba(229,9,20,0.12) 0%, rgba(18,18,20,0.98) 58%, #09090A 100%)',
        accentOpacity: 'bg-[#F5F5F7]/75',
        align: 'left',
      };
    default:
      return {
        bgStyle:
          'radial-gradient(95% 95% at 80% 85%, rgba(229,9,20,0.13) 0%, rgba(20,20,23,0.97) 55%, #0A0A0B 100%)',
        accentOpacity: 'bg-[#E50914]',
        align: 'center',
      };
  }
}

export function ArtworkImage({
  slot,
  title,
  subtitle,
  config,
  fallbackVideoId,
  secondaryFallbackVideoId,
  className = '',
  priority = false,
  aspectClass,
  alt,
}: ArtworkImageProps) {
  const { artworkUrlMap, failedArtworkUrls, markArtworkUrlFailed } = useCatalogue();
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  const uploadedObjectUrl =
    config?.mode === 'uploaded' && config.uploadedAssetId
      ? artworkUrlMap[config.uploadedAssetId] ?? null
      : null;

  const resolved = useMemo(
    () =>
      resolveActiveArtwork({
        slot,
        config,
        uploadedObjectUrl,
        fallbackVideoId,
        secondaryFallbackVideoId,
        failedUrls: failedArtworkUrls,
      }),
    [slot, config, uploadedObjectUrl, fallbackVideoId, secondaryFallbackVideoId, failedArtworkUrls]
  );

  const ratioClass =
    aspectClass ?? (slot === 'poster' ? 'aspect-[2/3]' : 'aspect-video');

  const isPortraitWithLandscapeSource =
    slot === 'poster' && resolved.source !== 'fallback' && resolved.isLandscapeSource;

  const canCustomFrame =
    resolved.source === 'uploaded' || resolved.source === 'external';
  const focalX = canCustomFrame ? config?.focalX ?? 50 : 50;
  const focalY = canCustomFrame ? config?.focalY ?? 50 : 50;
  const zoom = canCustomFrame ? Math.max(1, Math.min(2, config?.zoom ?? 1)) : 1;

  // YouTube returns a 120x90 grey placeholder image (HTTP 200) when maxresdefault/sddefault is missing.
  // Detect that immediately onLoad and advance cleanly to the next real resolution without loops.
  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (
      resolved.source === 'youtube' &&
      img.naturalWidth <= 120 &&
      img.naturalHeight <= 90
    ) {
      markArtworkUrlFailed(resolved.url);
      return;
    }
    setLoadedUrl(resolved.url);
  };

  if (resolved.source === 'fallback') {
    const tone = getEditorialSurfaceTone(`${title}-${subtitle ?? ''}`);

    return (
      <div
        role="img"
        aria-label={alt ?? title}
        style={{ background: tone.bgStyle }}
        className={`relative w-full ${ratioClass} overflow-hidden flex items-center justify-center p-4 sm:p-5 select-none ${className}`}
      >
        <p
          dir="auto"
          className={`relative z-10 text-center font-bold tracking-tight text-[#F5F5F7]/95 leading-[1.2] line-clamp-3 ${
            slot === 'backdrop'
              ? 'text-2xl sm:text-4xl max-w-2xl'
              : slot === 'poster'
              ? 'text-sm sm:text-base'
              : 'text-sm sm:text-base'
          }`}
        >
          {title}
        </p>
      </div>
    );
  }

  // Portrait (2:3) poster with a landscape YouTube still: clean full-bleed edge-to-edge crop (no extra text/header clutter)
  if (isPortraitWithLandscapeSource) {
    const cropStyle = resolved.hasLetterboxBars
      ? { transform: 'scale(1.38)' }
      : undefined;

    return (
      <div
        className={`relative w-full ${ratioClass} overflow-hidden bg-[#141414] ${className}`}
      >
        <img
          src={resolved.url}
          alt={alt ?? title}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={handleImageLoad}
          onError={() => markArtworkUrlFailed(resolved.url)}
          style={cropStyle}
          className={`w-full h-full object-cover object-center transition-opacity duration-200 ${
            loadedUrl === resolved.url ? 'opacity-100' : 'opacity-90'
          }`}
        />
      </div>
    );
  }

  // Standard 16:9 (or dedicated 2:3 custom poster) full-bleed render
  // - Automatically crops baked-in 4:3 YouTube black bars (sddefault/hqdefault) cleanly.
  // - For hero/details backdrops using raw YouTube thumbnails, applies clean cinematic overscan
  //   so corner episode numbers (e.g. "1") and channel badges sit outside the visible frame.
  const youtubeBackdropOverscan =
    slot === 'backdrop' && resolved.source === 'youtube'
      ? {
          objectPosition: '42% 38%',
          transform: resolved.hasLetterboxBars ? 'scale(1.42)' : 'scale(1.26)',
          transformOrigin: '38% 58%',
        }
      : resolved.hasLetterboxBars
      ? { transform: 'scale(1.35)' }
      : undefined;

  const customFrameStyle = canCustomFrame
    ? {
        objectPosition: `${focalX}% ${focalY}%`,
        transform: zoom > 1 ? `scale(${zoom})` : undefined,
        transformOrigin: `${focalX}% ${focalY}%`,
      }
    : youtubeBackdropOverscan;

  return (
    <div
      className={`relative w-full ${ratioClass} overflow-hidden bg-[#141414] ${className}`}
    >
      <img
        src={resolved.url}
        alt={alt ?? title}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={handleImageLoad}
        onError={() => markArtworkUrlFailed(resolved.url)}
        className={`w-full h-full object-cover transition-opacity duration-200 ${
          loadedUrl === resolved.url ? 'opacity-100' : 'opacity-85'
        }`}
        style={customFrameStyle}
      />
    </div>
  );
}
