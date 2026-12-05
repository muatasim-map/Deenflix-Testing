import type { ReferenceType } from '../types/catalogue';

export interface ParsedYouTubeUrl {
  valid: boolean;
  referenceType: ReferenceType;
  videoId: string;
  playlistId: string;
  normalizedUrl: string;
  error?: string;
}

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,}$/;

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function isValidYouTubeVideoId(id: string | undefined | null): boolean {
  if (!id) return false;
  return YOUTUBE_VIDEO_ID_RE.test(id.trim());
}

export function isValidYouTubePlaylistId(id: string | undefined | null): boolean {
  if (!id) return false;
  return YOUTUBE_PLAYLIST_ID_RE.test(id.trim());
}

/**
 * Parses and classifies a YouTube URL strictly.
 * Never guesses video IDs from channel or search URLs.
 */
export function parseYouTubeUrl(rawUrl: string | undefined | null): ParsedYouTubeUrl {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) {
    return {
      valid: true,
      referenceType: 'Missing',
      videoId: '',
      playlistId: '',
      normalizedUrl: '',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      referenceType: 'Missing',
      videoId: '',
      playlistId: '',
      normalizedUrl: trimmed,
      error: 'Invalid URL syntax. Provide a full https:// YouTube URL.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      referenceType: 'Missing',
      videoId: '',
      playlistId: '',
      normalizedUrl: trimmed,
      error: 'Only http:// or https:// URLs are supported.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) {
    return {
      valid: false,
      referenceType: 'Missing',
      videoId: '',
      playlistId: '',
      normalizedUrl: trimmed,
      error: 'URL must belong to youtube.com or youtu.be.',
    };
  }

  const pathname = parsed.pathname;
  const searchParams = parsed.searchParams;

  // Search reference: /results?search_query=...
  if (pathname === '/results' || searchParams.has('search_query')) {
    return {
      valid: true,
      referenceType: 'Search',
      videoId: '',
      playlistId: '',
      normalizedUrl: trimmed,
    };
  }

  // youtu.be/<videoId>
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const seg = pathname.split('/').filter(Boolean)[0] ?? '';
    const listParam = searchParams.get('list') ?? '';
    if (isValidYouTubeVideoId(seg)) {
      return {
        valid: true,
        referenceType: 'Direct video',
        videoId: seg,
        playlistId: isValidYouTubePlaylistId(listParam) ? listParam : '',
        normalizedUrl: `https://www.youtube.com/watch?v=${seg}`,
      };
    }
    return {
      valid: false,
      referenceType: 'Missing',
      videoId: '',
      playlistId: '',
      normalizedUrl: trimmed,
      error: 'Unrecognized youtu.be video ID.',
    };
  }

  // /watch?v=<videoId>
  if (pathname === '/watch') {
    const v = searchParams.get('v') ?? '';
    const list = searchParams.get('list') ?? '';
    if (isValidYouTubeVideoId(v)) {
      return {
        valid: true,
        referenceType: 'Direct video',
        videoId: v,
        playlistId: isValidYouTubePlaylistId(list) ? list : '',
        normalizedUrl: `https://www.youtube.com/watch?v=${v}`,
      };
    }
    if (isValidYouTubePlaylistId(list)) {
      return {
        valid: true,
        referenceType: 'Playlist',
        videoId: '',
        playlistId: list,
        normalizedUrl: `https://www.youtube.com/playlist?list=${list}`,
      };
    }
    return {
      valid: false,
      referenceType: 'Missing',
      videoId: '',
      playlistId: '',
      normalizedUrl: trimmed,
      error: 'Watch URL does not contain a valid 11-character video ID.',
    };
  }

  // /embed/<id>, /shorts/<id>, /live/<id>, /v/<id>
  const directPathMatch = pathname.match(/^\/(embed|shorts|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
  if (directPathMatch) {
    const videoId = directPathMatch[2];
    const list = searchParams.get('list') ?? '';
    return {
      valid: true,
      referenceType: 'Direct video',
      videoId,
      playlistId: isValidYouTubePlaylistId(list) ? list : '',
      normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
    };
  }

  // /playlist?list=<playlistId>
  if (pathname === '/playlist') {
    const list = searchParams.get('list') ?? '';
    if (isValidYouTubePlaylistId(list)) {
      return {
        valid: true,
        referenceType: 'Playlist',
        videoId: '',
        playlistId: list,
        normalizedUrl: `https://www.youtube.com/playlist?list=${list}`,
      };
    }
    return {
      valid: false,
      referenceType: 'Missing',
      videoId: '',
      playlistId: '',
      normalizedUrl: trimmed,
      error: 'Playlist URL is missing a valid list ID.',
    };
  }

  // Channel references: /channel/..., /@handle..., /c/..., /user/...
  if (
    pathname.startsWith('/channel/') ||
    pathname.startsWith('/@') ||
    pathname.startsWith('/c/') ||
    pathname.startsWith('/user/')
  ) {
    return {
      valid: true,
      referenceType: 'Channel',
      videoId: '',
      playlistId: '',
      normalizedUrl: trimmed,
    };
  }

  return {
    valid: false,
    referenceType: 'Missing',
    videoId: '',
    playlistId: '',
    normalizedUrl: trimmed,
    error: 'Unrecognized YouTube URL path. Use a direct video, playlist, channel, or search URL.',
  };
}

export function getYouTubeThumbnailUrl(
  videoId: string,
  quality: 'hq' | 'mq' | 'sd' | 'maxres' = 'hq'
): string | null {
  if (!isValidYouTubeVideoId(videoId)) return null;
  const map: Record<typeof quality, string> = {
    mq: 'mqdefault.jpg',
    hq: 'hqdefault.jpg',
    sd: 'sddefault.jpg',
    maxres: 'maxresdefault.jpg',
  };
  return `https://i.ytimg.com/vi/${videoId}/${map[quality]}`;
}

export function getYouTubeWatchUrl(videoId: string): string | null {
  if (!isValidYouTubeVideoId(videoId)) return null;
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function getYouTubePlayerErrorMessage(errorCode: number): {
  title: string;
  detail: string;
  canOpenOnYouTube: boolean;
} {
  switch (errorCode) {
    case 2:
      return {
        title: 'Invalid video reference',
        detail: 'The YouTube video identifier appears malformed or unsupported.',
        canOpenOnYouTube: false,
      };
    case 5:
      return {
        title: 'Browser playback issue',
        detail: 'Your browser encountered an HTML5 playback error with this YouTube stream.',
        canOpenOnYouTube: true,
      };
    case 100:
      return {
        title: 'Video unavailable on YouTube',
        detail: 'This video may have been removed or set to private by the original uploader.',
        canOpenOnYouTube: false,
      };
    case 101:
    case 150:
      return {
        title: 'Embedding disabled by rights holder',
        detail: 'The creator or rights holder has disabled embedded playback for this video.',
        canOpenOnYouTube: true,
      };
    default:
      return {
        title: 'Playback unavailable',
        detail: 'We could not load the YouTube player right now. Check your internet connection or try again.',
        canOpenOnYouTube: true,
      };
  }
}

/** Lazy singleton loader for the official YouTube IFrame Player API */
let ytApiPromise: Promise<typeof window.YT> | null = null;

declare global {
  interface Window {
    YT: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getVideoData?: () => { video_id?: string; title?: string };
  destroy: () => void;
}

export function loadYouTubeIframeApi(): Promise<typeof window.YT> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requires a browser environment.'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      ytApiPromise = null;
      reject(new Error('Timed out while loading the official YouTube IFrame Player API.'));
    }, 12000);

    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      if (previousReady) {
        try {
          previousReady();
        } catch {
          // ignore
        }
      }
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve(window.YT);
      } else {
        ytApiPromise = null;
        reject(new Error('YouTube IFrame API loaded without Player constructor.'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeout);
        ytApiPromise = null;
        reject(new Error('Failed to load the YouTube IFrame Player API script.'));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}
