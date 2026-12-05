import { useEffect, useRef, useState } from 'react';
import {
  isValidYouTubeVideoId,
  loadYouTubeIframeApi,
  type YTPlayerInstance,
} from '../lib/youtube';

interface AmbientVideoPreviewProps {
  videoId: string;
  active: boolean;
  muted: boolean;
  allowReducedMotion?: boolean;
  onPlayingChange?: (playing: boolean) => void;
  onUnavailable?: (videoId: string) => void;
  className?: string;
}

/**
 * Lightweight background YouTube IFrame preview layer.
 * - Starts muted for browser autoplay compliance and exposes live mute/unmute sync.
 * - Stays hidden (opacity-0) behind ArtworkImage until YT.PlayerState.PLAYING fires.
 * - Silently notifies parent & hides on playback/embedding error or offline state.
 */
export function AmbientVideoPreview({
  videoId,
  active,
  muted,
  allowReducedMotion = false,
  onPlayingChange,
  onUnavailable,
  className = '',
}: AmbientVideoPreviewProps) {
  const [isPlaying, setIsPlaying] = useState(false);

  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const mutedRef = useRef(muted);
  const onPlayingChangeRef = useRef(onPlayingChange);
  const onUnavailableRef = useRef(onUnavailable);

  mutedRef.current = muted;
  onPlayingChangeRef.current = onPlayingChange;
  onUnavailableRef.current = onUnavailable;

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      if (muted) {
        player.mute();
      } else {
        player.unMute();
      }
    } catch {
      // Ignore if player is still initializing or already torn down
    }
  }, [muted]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const canMount =
      active &&
      isValidYouTubeVideoId(videoId) &&
      (typeof navigator === 'undefined' || navigator.onLine !== false) &&
      (!reducedMotion || allowReducedMotion);

    if (!canMount) {
      setIsPlaying(false);
      onPlayingChangeRef.current?.(false);
      return;
    }

    let cancelled = false;
    setIsPlaying(false);
    onPlayingChangeRef.current?.(false);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !mountRef.current) return;

        mountRef.current.innerHTML = '';
        const target = document.createElement('div');
        target.className = 'w-full h-full';
        mountRef.current.appendChild(target);

        const player = new YT.Player(target, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            mute: 1,
            controls: 0,
            disablekb: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            fs: 0,
            iv_load_policy: 3,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              try {
                if (mutedRef.current) {
                  event.target.mute();
                } else {
                  event.target.unMute();
                }
                event.target.playVideo();
              } catch {
                // Ignore transient player ready issues
              }
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const state = event.data;
              if (state === YT.PlayerState.PLAYING) {
                setIsPlaying(true);
                onPlayingChangeRef.current?.(true);
              } else if (state === YT.PlayerState.ENDED) {
                try {
                  event.target.seekTo(0, true);
                  event.target.playVideo();
                } catch {
                  setIsPlaying(false);
                  onPlayingChangeRef.current?.(false);
                }
              }
            },
            onError: () => {
              if (cancelled) return;
              setIsPlaying(false);
              onPlayingChangeRef.current?.(false);
              onUnavailableRef.current?.(videoId);
            },
          },
        });

        playerRef.current = player;
      })
      .catch(() => {
        if (cancelled) return;
        setIsPlaying(false);
        onPlayingChangeRef.current?.(false);
      });

    return () => {
      cancelled = true;
      setIsPlaying(false);
      onPlayingChangeRef.current?.(false);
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
  }, [active, videoId, allowReducedMotion]);

  return (
    <div
      aria-hidden="true"
      className={`ambient-video-stage pointer-events-none select-none absolute inset-0 overflow-hidden transition-opacity duration-500 ease-out ${
        isPlaying ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    >
      <div className="ambient-video-frame absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 scale-[1.16]">
        <div ref={mountRef} className="w-full h-full" />
      </div>
    </div>
  );
}
