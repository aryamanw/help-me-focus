import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';
import { act, render } from '@testing-library/react';
import type { SpotifyCtx } from './SpotifyProvider';

type Listener = (e: never) => void;

const h = vi.hoisted(() => {
  const state = {
    controller: null as null | {
      listeners: Record<string, Array<(e: unknown) => void>>;
      addListener: ReturnType<typeof vi.fn>;
      loadUri: ReturnType<typeof vi.fn>;
      play: ReturnType<typeof vi.fn>;
      togglePlay: ReturnType<typeof vi.fn>;
      resume: ReturnType<typeof vi.fn>;
      pause: ReturnType<typeof vi.fn>;
      destroy: ReturnType<typeof vi.fn>;
      emit: (ev: string, payload?: unknown) => void;
    },
    createController: null as unknown as Mock<(...a: unknown[]) => unknown>,
  };
  return state;
});

vi.mock('./iframeApi', () => ({
  loadIframeApi: () =>
    Promise.resolve({
      createController: (...args: unknown[]) => h.createController(...args),
    }),
}));

import { SpotifyProvider, useSpotify } from './SpotifyProvider';

let ctx: SpotifyCtx;
function Probe() {
  ctx = useSpotify();
  return null;
}

function setup() {
  return render(
    <SpotifyProvider>
      <Probe />
    </SpotifyProvider>,
  );
}

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const c = {
    listeners,
    addListener: vi.fn((ev: string, fn: Listener) => {
      (listeners[ev] ??= []).push(fn as (e: unknown) => void);
    }),
    loadUri: vi.fn(),
    play: vi.fn(),
    togglePlay: vi.fn(),
    resume: vi.fn(),
    pause: vi.fn(),
    destroy: vi.fn(),
    emit: (ev: string, payload?: unknown) => (listeners[ev] ?? []).forEach((fn) => fn(payload)),
  };
  h.controller = c;
  h.createController = vi.fn(
    (...a: unknown[]) => (a[2] as (c: unknown) => void)(c),
  );
});

describe('SpotifyProvider', () => {
  it('reflects playback_update in isPlaying and isPreview', async () => {
    setup();
    act(() => ctx.load('spotify:playlist:1'));
    await flush();
    act(() => h.controller!.emit('ready'));
    expect(ctx.ready).toBe(true);
    act(() =>
      h.controller!.emit('playback_update', {
        data: { isPaused: false, isBuffering: false, duration: 30_000, position: 0 },
      }),
    );
    expect(ctx.isPlaying).toBe(true);
    expect(ctx.isPreview).toBe(true);
    act(() =>
      h.controller!.emit('playback_update', {
        data: { isPaused: true, isBuffering: false, duration: 200_000, position: 0 },
      }),
    );
    expect(ctx.isPlaying).toBe(false);
    expect(ctx.isPreview).toBe(false);
  });

  it('creates the controller once, even when slot changes', async () => {
    setup();
    act(() => ctx.load('spotify:playlist:1'));
    await flush();
    const a = document.createElement('div');
    const b = document.createElement('div');
    act(() => ctx.setSlot(a));
    act(() => ctx.setSlot(b));
    act(() => ctx.setSlot(null));
    expect(h.createController).toHaveBeenCalledTimes(1);
  });

  it('load(uri) calls controller.loadUri after the first load', async () => {
    setup();
    act(() => ctx.load('spotify:playlist:1'));
    await flush();
    act(() => h.controller!.emit('ready'));
    act(() => ctx.load('spotify:playlist:2'));
    expect(h.controller!.loadUri).toHaveBeenCalledWith('spotify:playlist:2');
    expect(h.createController).toHaveBeenCalledTimes(1);
  });

  it('queues the latest uri and play until ready', async () => {
    setup();
    act(() => ctx.load('spotify:playlist:1'));
    act(() => ctx.load('spotify:playlist:2'));
    act(() => ctx.play());
    await flush();
    expect(h.createController.mock.calls[0][1]).toMatchObject({ uri: 'spotify:playlist:2' });
    expect(h.controller!.play).not.toHaveBeenCalled();
    act(() => h.controller!.emit('ready'));
    expect(h.controller!.play).toHaveBeenCalledTimes(1);
  });

  it('never hides the host element', async () => {
    const { container } = setup();
    const check = () => {
      const host = container.ownerDocument.querySelector('[data-spotify-host]') as HTMLElement;
      expect(host).toBeTruthy();
      expect(host.style.display).not.toBe('none');
      expect(host.style.visibility).not.toBe('hidden');
      expect(host.style.position).toBe('fixed');
    };
    check();
    act(() => ctx.load('spotify:playlist:1'));
    await flush();
    act(() => ctx.setSlot(document.createElement('div')));
    check();
    act(() => ctx.setSlot(null));
    check();
  });
});
