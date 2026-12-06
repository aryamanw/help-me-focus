export interface SpotifyPlaybackUpdate {
  data: { isPaused: boolean; isBuffering: boolean; duration: number; position: number };
}

export interface SpotifyEmbedController {
  addListener(event: 'ready', fn: () => void): void;
  addListener(event: 'playback_update', fn: (e: SpotifyPlaybackUpdate) => void): void;
  loadUri(uri: string): void;
  play(): void;
  togglePlay(): void;
  resume(): void;
  pause(): void;
  destroy(): void;
}

export interface SpotifyIFrameAPI {
  createController(
    element: HTMLElement,
    options: { uri: string; width: string | number; height: string | number },
    callback: (controller: SpotifyEmbedController) => void,
  ): void;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIFrameAPI) => void;
  }
}

const SCRIPT_SRC = 'https://open.spotify.com/embed/iframe-api/v1';
export const API_LOAD_TIMEOUT_MS = 10_000;
let apiPromise: Promise<SpotifyIFrameAPI> | null = null;

/**
 * Loads the Spotify iFrame API script and resolves its IFrameAPI object.
 * Concurrent calls share one live attempt; a failed or timed-out attempt is
 * cleaned up so the next call starts a fresh one.
 */
export function loadIframeApi(): Promise<SpotifyIFrameAPI> {
  if (apiPromise) return apiPromise;
  const promise = new Promise<SpotifyIFrameAPI>((resolve, reject) => {
    const script = document.createElement('script');
    let timer = 0;
    const cleanup = () => {
      window.clearTimeout(timer);
      script.onerror = null;
      script.remove();
      if (window.onSpotifyIframeApiReady === onReady) window.onSpotifyIframeApiReady = undefined;
    };
    const fail = (message: string) => {
      cleanup();
      if (apiPromise === promise) apiPromise = null;
      reject(new Error(message));
    };
    const onReady = (api: SpotifyIFrameAPI) => {
      window.clearTimeout(timer);
      resolve(api);
    };
    window.onSpotifyIframeApiReady = onReady;
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onerror = () => fail('Spotify iFrame API failed to load');
    timer = window.setTimeout(() => fail('Spotify iFrame API timed out'), API_LOAD_TIMEOUT_MS);
    document.body.appendChild(script);
  });
  apiPromise = promise;
  return promise;
}
