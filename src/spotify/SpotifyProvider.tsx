import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { loadIframeApi } from './iframeApi';
import type { SpotifyEmbedController } from './iframeApi';

export interface SpotifyCtx {
  isPlaying: boolean;
  isPreview: boolean;
  ready: boolean;
  failed: boolean;
  load(uri: string): void;
  play(): void;
  togglePlay(): void;
  pause(): void;
  setSlot(el: HTMLElement | null): void;
}

const Ctx = createContext<SpotifyCtx | null>(null);

const EMBED_HEIGHT = 80;
const CORNER_WIDTH = 300;
const CORNER_MARGIN = 16;
const FOCUS_RECOVERY_MS = 1_500;
const PREVIEW_MAX_MS = 31_000;

export function SpotifyProvider({ children }: { children: React.ReactNode }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hasController, setHasController] = useState(false);
  const [slot, setSlotState] = useState<HTMLElement | null>(null);

  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<SpotifyEmbedController | null>(null);
  const startedRef = useRef(false);
  const attemptRef = useRef(0);
  const readyRef = useRef(false);
  const pendingUriRef = useRef<string | null>(null);
  const appliedUriRef = useRef<string | null>(null);
  const pendingPlayRef = useRef(false);
  const unmountedRef = useRef(false);

  const applyPending = useCallback(() => {
    const c = controllerRef.current;
    if (!c || !readyRef.current) return;
    const uri = pendingUriRef.current;
    if (uri && uri !== appliedUriRef.current) {
      appliedUriRef.current = uri;
      c.loadUri(uri);
    }
    if (pendingPlayRef.current) {
      pendingPlayRef.current = false;
      c.play();
    }
  }, []);

  const start = useCallback(() => {
    startedRef.current = true;
    setFailed(false);
    const attempt = ++attemptRef.current;
    const isCurrent = () => attemptRef.current === attempt && !unmountedRef.current;
    loadIframeApi().then(
      (api) => {
        const host = hostRef.current;
        const uri = pendingUriRef.current;
        if (!isCurrent() || !host || !uri) return;
        const el = document.createElement('div');
        host.appendChild(el);
        appliedUriRef.current = uri;
        api.createController(el, { uri, width: '100%', height: EMBED_HEIGHT }, (controller) => {
          if (!isCurrent()) {
            controller.destroy();
            el.remove();
            return;
          }
          controllerRef.current = controller;
          setHasController(true);
          controller.addListener('ready', () => {
            if (controllerRef.current !== controller) return;
            readyRef.current = true;
            setReady(true);
            applyPending();
          });
          controller.addListener('playback_update', (e) => {
            if (controllerRef.current !== controller) return;
            setIsPlaying(!e.data.isPaused);
            setIsPreview(e.data.duration > 0 && e.data.duration <= PREVIEW_MAX_MS);
          });
        });
      },
      () => {
        if (!isCurrent()) return;
        // Allow the next explicit load() to start a fresh attempt.
        startedRef.current = false;
        // A queued play belongs to the failed attempt; a later silent load must not inherit it.
        pendingPlayRef.current = false;
        setFailed(true);
      },
    );
  }, [applyPending]);

  const load = useCallback(
    (uri: string) => {
      pendingUriRef.current = uri;
      if (!startedRef.current) start();
      else applyPending();
    },
    [start, applyPending],
  );

  const play = useCallback(() => {
    if (controllerRef.current && readyRef.current) controllerRef.current.play();
    else pendingPlayRef.current = true;
  }, []);
  const togglePlay = useCallback(() => controllerRef.current?.togglePlay(), []);
  const pause = useCallback(() => {
    pendingPlayRef.current = false;
    controllerRef.current?.pause();
  }, []);
  const setSlot = useCallback((el: HTMLElement | null) => setSlotState(el), []);

  // Position the host over the slot, or in a corner when there is no slot.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const position = () => {
      if (slot) {
        const r = slot.getBoundingClientRect();
        host.style.top = `${r.top}px`;
        host.style.left = `${r.left}px`;
        host.style.width = `${r.width}px`;
        host.style.right = 'auto';
        host.style.bottom = 'auto';
      } else {
        host.style.top = 'auto';
        host.style.left = 'auto';
        host.style.right = `${CORNER_MARGIN}px`;
        host.style.bottom = `${CORNER_MARGIN}px`;
        host.style.width = `${CORNER_WIDTH}px`;
      }
      host.style.height = `${EMBED_HEIGHT}px`;
    };
    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, { capture: true, passive: true });
    let ro: ResizeObserver | undefined;
    if (slot && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(position);
      ro.observe(slot);
    }
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, { capture: true });
      ro?.disconnect();
    };
  }, [slot]);

  // Clicking inside the cross-origin iframe steals keyboard focus; hand it back.
  useEffect(() => {
    let timer: number | undefined;
    const onBlur = () => {
      const active = document.activeElement;
      if (active && active.tagName === 'IFRAME' && hostRef.current?.contains(active)) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => window.focus(), FOCUS_RECOVERY_MS);
      }
    };
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      controllerRef.current?.destroy();
      controllerRef.current = null;
    };
  }, []);

  const value = useMemo<SpotifyCtx>(
    () => ({ isPlaying, isPreview, ready, failed, load, play, togglePlay, pause, setSlot }),
    [isPlaying, isPreview, ready, failed, load, play, togglePlay, pause, setSlot],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div
        ref={hostRef}
        data-spotify-host
        style={{ position: 'fixed', zIndex: 10, pointerEvents: hasController ? 'auto' : 'none', height: EMBED_HEIGHT, width: CORNER_WIDTH, right: CORNER_MARGIN, bottom: CORNER_MARGIN }}
      />
    </Ctx.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSpotify(): SpotifyCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSpotify must be used within SpotifyProvider');
  return v;
}
