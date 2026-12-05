import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import {
  getYouTubePlayerErrorMessage,
  getYouTubeWatchUrl,
  isValidYouTubeVideoId,
  loadYouTubeIframeApi,
  type YTPlayerInstance,
} from '../lib/youtube';
import { formatTimestamp } from '../lib/storage';
import type { ArtworkSlotConfig } from '../types/catalogue';
import { ArtworkImage } from './ArtworkImage';

interface YouTubePlayerProps {
  videoId: string;
  title: string;
  subtitle?: string;
  artworkConfig?: ArtworkSlotConfig;
  resumeSeconds?: number;
  cinemaMode: boolean;
  onToggleCinemaMode: () => void;
  onProgress: (positionSeconds: number, durationSeconds: number, ended?: boolean) => void;
  onPlaybackError?: (videoId: string, errorCode: number) => void;
}

export function YouTubePlayer({
  videoId,
  title,
  subtitle,
  artworkConfig,
  resumeSeconds = 0,
  cinemaMode,
  onToggleCinemaMode,
  onProgress,
  onPlaybackError,
}: YouTubePlayerProps) {
  const [activated, setActivated] = useState(false);
  const [loadingApi, setLoadingApi] = useState(false);
  const [errorState, setErrorState] = useState<{
    title: string;
    detail: string;
    canOpenOnYouTube: boolean;
  } | null>(null);
  const [attemptKey, setAttemptKey] = useState(0);

  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const hasPlayedRef = useRef(false);
  const lastSavedRef = useRef<{ pos: number; dur: number }>({ pos: 0, dur: 0 });
  const onProgressRef = useRef(onProgress);
  const onErrorRef = useRef(onPlaybackError);

  onProgressRef.current = onProgress;
  onErrorRef.current = onPlaybackError;

  // Reset player facade cleanly whenever videoId changes
  useEffect(() => {
    setActivated(false);
    setErrorState(null);
    setLoadingApi(false);
    hasPlayedRef.current = false;
    lastSavedRef.current = { pos: 0, dur: 0 };
  }, [videoId]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const flushVerifiedProgress = useCallback((ended = false) => {
    const player = playerRef.current;
    if (!player || !hasPlayedRef.current) return;
    try {
      const dur = player.getDuration();
      const pos = player.getCurrentTime();
      if (Number.isFinite(dur) && dur >= 5 && Number.isFinite(pos) && pos >= 0) {
        lastSavedRef.current = { pos, dur };
        onProgressRef.current(pos, dur, ended);
      }
    } catch {
      // Ignore if player already destroyed
    }
  }, []);

  useEffect(() => {
    if (!activated) return;
    if (!isValidYouTubeVideoId(videoId)) {
      setErrorState(getYouTubePlayerErrorMessage(2));
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorState({
        title: 'Internet connection required',
        detail:
          'You appear to be offline. YouTube video streams cannot be cached offline and require an active connection.',
        canOpenOnYouTube: false,
      });
      return;
    }

    let cancelled = false;
    setLoadingApi(true);
    setErrorState(null);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !mountRef.current) return;

        // Clean dedicated target element inside mountRef so YT.Player replaces it safely
        mountRef.current.innerHTML = '';
        const target = document.createElement('div');
        target.className = 'w-full h-full';
        mountRef.current.appendChild(target);

        const player = new YT.Player(target, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            controls: 1,
            rel: 0,
            playsinline: 1,
            fs: 1,
            enablejsapi: 1,
            autoplay: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              setLoadingApi(false);
              if (resumeSeconds > 2) {
                try {
                  const dur = event.target.getDuration();
                  const safeSeek =
                    Number.isFinite(dur) && dur > 10
                      ? Math.min(resumeSeconds, dur - 5)
                      : resumeSeconds;
                  if (safeSeek > 0) {
                    event.target.seekTo(safeSeek, true);
                  }
                } catch {
                  // Continue playback from start if seek fails
                }
              }
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const state = event.data;
              if (state === YT.PlayerState.PLAYING) {
                hasPlayedRef.current = true;
                stopPolling();
                pollTimerRef.current = window.setInterval(() => {
                  try {
                    if (
                      playerRef.current &&
                      playerRef.current.getPlayerState() === YT.PlayerState.PLAYING
                    ) {
                      flushVerifiedProgress(false);
                    }
                  } catch {
                    // ignore
                  }
                }, 5000);
              } else if (state === YT.PlayerState.PAUSED) {
                stopPolling();
                flushVerifiedProgress(false);
              } else if (state === YT.PlayerState.ENDED) {
                stopPolling();
                flushVerifiedProgress(true);
              } else {
                // Buffering / unstarted / cued — never record as verified playback progress
                stopPolling();
              }
            },
            onError: (event) => {
              if (cancelled) return;
              stopPolling();
              setLoadingApi(false);
              setErrorState(getYouTubePlayerErrorMessage(event.data));
              onErrorRef.current?.(videoId, event.data);
            },
          },
        });

        playerRef.current = player;
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadingApi(false);
        setErrorState({
          title: 'Could not load YouTube player',
          detail:
            err instanceof Error
              ? err.message
              : 'Network or browser restrictions prevented loading the official YouTube IFrame API.',
          canOpenOnYouTube: true,
        });
      });

    return () => {
      cancelled = true;
      stopPolling();
      flushVerifiedProgress(false);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
      if (mountRef.current) {
        mountRef.current.innerHTML = '';
      }
    };
  }, [activated, videoId, attemptKey, resumeSeconds, stopPolling, flushVerifiedProgress]);

  const officialWatchUrl = getYouTubeWatchUrl(videoId);

  return (
    <div className="space-y-3">
      {/* Dedicated responsive 16:9 black theatre container — native YT controls remain completely unobstructed */}
      <div
        className={`relative w-full aspect-video bg-black overflow-hidden border border-white/[0.08] ${
          cinemaMode ? 'rounded-none sm:rounded-[4px]' : 'rounded-[4px]'
        }`}
      >
        {!activated ? (
          /* Custom artwork facade BEFORE iframe creation; completely removed once clicked */
          <div className="relative w-full h-full">
            <ArtworkImage
              slot="backdrop"
              title={title}
              subtitle={subtitle}
              config={artworkConfig}
              fallbackVideoId={videoId}
              priority
              aspectClass="w-full h-full"
              className="w-full h-full"
              alt={`${title} video preview`}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/30"
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-4">
              <button
                type="button"
                onClick={() => setActivated(true)}
                aria-label={`Play ${title} on official YouTube player`}
                className="min-h-[54px] px-7 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] font-bold text-base inline-flex items-center gap-2.5 shadow-2xl transition-transform hover:scale-[1.03]"
              >
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                <span>
                  {resumeSeconds > 2
                    ? `Resume from ${formatTimestamp(resumeSeconds)}`
                    : 'Play Video'}
                </span>
              </button>
              <p className="text-xs text-[#D4D4D8] max-w-md">
                Loads the official YouTube embedded player. Standard YouTube controls, captions, and ads remain enabled.
              </p>
            </div>
          </div>
        ) : errorState ? (
          <div
            role="alert"
            className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#0D0D0D] space-y-4"
          >
            {typeof navigator !== 'undefined' && !navigator.onLine ? (
              <WifiOff className="w-8 h-8 text-[#A1A1AA]" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-8 h-8 text-[#E50914]" aria-hidden="true" />
            )}
            <div className="space-y-1 max-w-md">
              <h2 className="text-lg font-bold text-[#F5F5F7]">{errorState.title}</h2>
              <p className="text-sm text-[#A1A1AA]">{errorState.detail}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setErrorState(null);
                  setAttemptKey((k) => k + 1);
                }}
                className="min-h-[44px] px-4 rounded-[4px] bg-[#F5F5F7] hover:bg-white text-[#080808] text-sm font-semibold inline-flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Retry
              </button>
              {errorState.canOpenOnYouTube && officialWatchUrl && (
                <a
                  href={officialWatchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-[4px] bg-[#262626] hover:bg-[#333333] text-[#F5F5F7] text-sm font-semibold inline-flex items-center gap-2"
                >
                  <span>Watch on YouTube</span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="relative w-full h-full">
            <div ref={mountRef} className="w-full h-full" />
            {loadingApi && (
              <div className="absolute inset-0 bg-black/80 flex items-center justify-center pointer-events-none">
                <p className="text-sm text-[#D4D4D8]">Initializing official YouTube player...</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Controls strictly OUTSIDE the YouTube iframe */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-3 text-[#A1A1AA]">
          <span>Official YouTube Player</span>
          {officialWatchUrl && (
            <a
              href={officialWatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#F5F5F7] hover:underline"
            >
              <span>Original source on YouTube</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCinemaMode}
          aria-pressed={cinemaMode}
          className="min-h-[38px] px-3.5 rounded-[4px] bg-[#111113] hover:bg-[#1E1E22] border border-white/15 text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          {cinemaMode ? (
            <>
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
              <span>Standard View</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
              <span>Cinema Mode</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
