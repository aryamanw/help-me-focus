import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpotifyIFrameAPI } from './iframeApi';

const scripts = () => document.querySelectorAll('script[src*="spotify"]');
const fakeApi = { createController: vi.fn() } as SpotifyIFrameAPI;

let loadIframeApi: typeof import('./iframeApi').loadIframeApi;
let API_LOAD_TIMEOUT_MS: number;

describe('loadIframeApi', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules(); // the loader caches its promise at module level
    ({ loadIframeApi, API_LOAD_TIMEOUT_MS } = await import('./iframeApi'));
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    window.onSpotifyIframeApiReady = undefined;
  });

  it('shares one live attempt between concurrent calls', async () => {
    const a = loadIframeApi();
    const b = loadIframeApi();
    expect(a).toBe(b);
    expect(scripts()).toHaveLength(1);
    window.onSpotifyIframeApiReady!(fakeApi);
    await expect(a).resolves.toBe(fakeApi);
  });

  it('retries after a script error', async () => {
    const first = loadIframeApi();
    const failure = expect(first).rejects.toThrow(/failed to load/);
    (scripts()[0] as HTMLScriptElement).onerror!(new Event('error'));
    await failure;
    expect(scripts()).toHaveLength(0);
    const second = loadIframeApi();
    expect(second).not.toBe(first);
    expect(scripts()).toHaveLength(1);
    window.onSpotifyIframeApiReady!(fakeApi);
    await expect(second).resolves.toBe(fakeApi);
  });

  it('times out with no response and allows a fresh attempt', async () => {
    const first = loadIframeApi();
    const failure = expect(first).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(API_LOAD_TIMEOUT_MS);
    await failure;
    expect(scripts()).toHaveLength(0);
    expect(window.onSpotifyIframeApiReady).toBeUndefined();
    const second = loadIframeApi();
    expect(second).not.toBe(first);
    expect(scripts()).toHaveLength(1);
    window.onSpotifyIframeApiReady!(fakeApi);
    await expect(second).resolves.toBe(fakeApi);
  });

  it('does not time out after the API is ready', async () => {
    const p = loadIframeApi();
    window.onSpotifyIframeApiReady!(fakeApi);
    await vi.advanceTimersByTimeAsync(API_LOAD_TIMEOUT_MS * 2);
    await expect(p).resolves.toBe(fakeApi);
    expect(loadIframeApi()).toBe(p);
  });
});
