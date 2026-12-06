import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, exportData, importData, loadData, saveData } from './storage';
import type { AppData } from './types';

const KEY = 'help-me-focus';

function sample(): AppData {
  return {
    schemaVersion: 1,
    settings: { ...DEFAULT_SETTINGS, workMin: 30 },
    playlists: [
      { id: 'p1', spotifyUrl: 'https://open.spotify.com/playlist/x', uri: 'spotify:playlist:x', title: 'Deep', coverUrl: null },
    ],
    parkedThoughts: [{ id: 't1', text: 'email Sam', createdAt: 1, sessionId: 's1', done: false }],
    sessions: [
      {
        id: 's1', task: 'write', startedAt: 1, endedAt: 2, plannedMinutes: 25, focusedMs: 1500000,
        completed: true, reflection: 'stayed', awayMs: 0, awayCount: 0, playlistId: 'p1',
      },
    ],
    activeSession: null,
  };
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('storage', () => {
  it('loadData returns defaults when storage empty', () => {
    const d = loadData();
    expect(d.settings).toEqual({
      workMin: 25, shortBreakMin: 5, longBreakMin: 15, longBreakEvery: 4,
      checkInEnabled: true, awayTrackingEnabled: true, previewHintSeen: false, lastPlaylistId: null,
    });
    expect(d.schemaVersion).toBe(1);
    expect(d.playlists).toEqual([]);
    expect(d.parkedThoughts).toEqual([]);
    expect(d.sessions).toEqual([]);
    expect(d.activeSession).toBeNull();
  });

  it('round-trips through save/load', () => {
    const d = sample();
    saveData(d);
    expect(loadData()).toEqual(d);
  });

  it('returns defaults when stored JSON is corrupt', () => {
    localStorage.setItem(KEY, '{nope');
    expect(loadData().settings).toEqual(DEFAULT_SETTINGS);
  });

  it('returns defaults when localStorage.getItem throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(loadData().settings).toEqual(DEFAULT_SETTINGS);
  });

  it('saveData does not throw when setItem throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveData(sample())).not.toThrow();
  });

  it('fills missing fields of partial stored data with defaults', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schemaVersion: 1, settings: { workMin: 40 }, sessions: sample().sessions }),
    );
    const d = loadData();
    expect(d.settings.workMin).toBe(40);
    expect(d.settings.checkInEnabled).toBe(true);
    expect(d.settings.previewHintSeen).toBe(false);
    expect(d.sessions).toHaveLength(1);
    expect(d.playlists).toEqual([]);
    expect(d.activeSession).toBeNull();
  });

  it('preserves activeSession across save/load', () => {
    const d = sample();
    d.activeSession = {
      task: 'write', playlistId: 'p1', cycleIndex: 2, sessionId: 's2', awayMs: 7000, awayCount: 1, startedAt: 5, savedAt: 150,
      timer: { phase: 'work', durationMs: 1500000, runningSince: 100, accumulatedMs: 200 },
    };
    saveData(d);
    expect(loadData().activeSession).toEqual(d.activeSession);
  });

  it('importData rejects non-JSON', () => {
    expect(importData('not json').ok).toBe(false);
  });

  it('importData rejects wrong shape', () => {
    expect(importData('{"foo":1}').ok).toBe(false);
  });

  it('importData accepts exportData output', () => {
    const d = sample();
    const r = importData(exportData(d));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual(d);
  });

  it('rejects malformed activeSession', () => {
    for (const a of [{}, { timer: null }, { timer: { phase: 'work', durationMs: 'x', accumulatedMs: 0, runningSince: null } }]) {
      localStorage.setItem('help-me-focus', JSON.stringify({ schemaVersion: 1, activeSession: a }));
      expect(loadData().activeSession).toBeNull();
    }
  });

  it('clamps imported settings', () => {
    const d = sample();
    const raw = JSON.parse(exportData(d));
    raw.settings = { ...raw.settings, workMin: 0, longBreakEvery: 0, shortBreakMin: 999, longBreakMin: 'x', checkInEnabled: 'yes' };
    const r = importData(JSON.stringify(raw));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.settings.workMin).toBe(1);
      expect(r.data.settings.longBreakEvery).toBe(2);
      expect(r.data.settings.shortBreakMin).toBe(120);
      expect(r.data.settings.longBreakMin).toBe(15);
      expect(r.data.settings.checkInEnabled).toBe(true);
    }
  });

  it('loadData without lastPlaylistId gives null', () => {
    localStorage.setItem(KEY, JSON.stringify({ schemaVersion: 1, settings: { workMin: 40 } }));
    expect(loadData().settings.lastPlaylistId).toBeNull();
  });

  it('merge: non-string lastPlaylistId becomes null, string is kept', () => {
    localStorage.setItem(KEY, JSON.stringify({ schemaVersion: 1, settings: { lastPlaylistId: 5 } }));
    expect(loadData().settings.lastPlaylistId).toBeNull();
    localStorage.setItem(KEY, JSON.stringify({ schemaVersion: 1, settings: { lastPlaylistId: 'p1' } }));
    expect(loadData().settings.lastPlaylistId).toBe('p1');
  });
});
