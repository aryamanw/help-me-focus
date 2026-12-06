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
      task: 'write', playlistId: 'p1', cycleIndex: 2, sessionId: 's2', awayMs: 7000, awayCount: 1, startedAt: 5, savedAt: 150, hiddenSince: 120,
      timer: { phase: 'work', durationMs: 1500000, runningSince: 100, accumulatedMs: 200 },
    };
    saveData(d);
    expect(loadData().activeSession).toEqual(d.activeSession);
  });

  it('loads a legacy active session without hiddenSince as null', () => {
    const d = sample();
    d.activeSession = {
      task: 'w', playlistId: null, cycleIndex: 1, sessionId: 's', awayMs: 0, awayCount: 0, startedAt: 5, savedAt: 9,
      timer: { phase: 'work', durationMs: 1000, runningSince: null, accumulatedMs: 0 },
    };
    saveData(d);
    expect(loadData().activeSession).toMatchObject({ hiddenSince: null });
    expect(importData(exportData(d)).ok).toBe(true);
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

describe('record validation', () => {
  const base = () => JSON.parse(exportData(sample()));
  const rejects = (mutate: (raw: Record<string, any>) => void) => {
    const raw = base();
    mutate(raw);
    expect(importData(JSON.stringify(raw)).ok).toBe(false);
  };

  it('rejects a null session before replacing current data', () => {
    expect(importData(JSON.stringify({ schemaVersion: 1, playlists: [], parkedThoughts: [], sessions: [null] })).ok).toBe(false);
  });

  it('rejects malformed playlists and thoughts', () => {
    rejects((r) => { r.playlists[0].title = 5; });
    rejects((r) => { r.playlists[0].coverUrl = 3; });
    rejects((r) => { r.playlists = [null]; });
    rejects((r) => { r.parkedThoughts[0].done = 'no'; });
    rejects((r) => { r.parkedThoughts[0].createdAt = -1; });
    rejects((r) => { r.parkedThoughts = [42]; });
  });

  it('rejects invalid session values', () => {
    rejects((r) => { r.sessions[0].reflection = 'great'; });
    rejects((r) => { r.sessions[0].focusedMs = -5; });
    rejects((r) => { r.sessions[0].startedAt = 9e15; });
    rejects((r) => { r.sessions[0].completed = 1; });
    rejects((r) => { r.sessions[0].playlistId = 7; });
  });

  it('rejects a non-finite session number', () => {
    const raw = base();
    raw.sessions[0].awayCount = 987654321;
    const text = JSON.stringify(raw).replace('987654321', '1e400');
    expect(JSON.parse(text).sessions[0].awayCount).toBe(Infinity);
    expect(importData(text).ok).toBe(false);
  });

  it('rejects an invalid active session', () => {
    const active = {
      task: 'x', playlistId: null, cycleIndex: 0, sessionId: 's', awayMs: 0, awayCount: 0, startedAt: 1, savedAt: 2,
      timer: { phase: 'work', durationMs: 1000, runningSince: null, accumulatedMs: 0 },
    };
    rejects((r) => { r.activeSession = { ...active, timer: { ...active.timer, phase: 'nap' } }; });
    rejects((r) => { r.activeSession = { ...active, sessionId: 4 }; });
    rejects((r) => { r.activeSession = { ...active, timer: { ...active.timer, durationMs: Infinity } }; });
    rejects((r) => { r.activeSession = { ...active, awayMs: -1 }; });
    rejects((r) => { r.activeSession = { ...active, hiddenSince: 'x' }; });
    rejects((r) => { r.activeSession = 'nope'; });
  });

  it('accepts empty task text and legacy active sessions without savedAt', () => {
    const raw = base();
    raw.sessions[0].task = '';
    raw.settings = { workMin: 20 };
    raw.activeSession = {
      task: '', playlistId: null, cycleIndex: 0, sessionId: 's', awayMs: 0, awayCount: 0, startedAt: 1,
      timer: { phase: 'shortBreak', durationMs: 1000, runningSince: 5, accumulatedMs: 0 },
    };
    const r = importData(JSON.stringify(raw));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.settings.checkInEnabled).toBe(true);
      expect(r.data.activeSession?.savedAt).toBeUndefined();
      expect(r.data.sessions[0].task).toBe('');
    }
  });

  it('does not copy unknown properties', () => {
    const raw = base();
    raw.sessions[0].extra = 'x';
    const r = importData(JSON.stringify(raw));
    expect(r.ok && 'extra' in r.data.sessions[0]).toBe(false);
  });

  it('keeps valid stored records and drops malformed siblings', () => {
    const d = sample();
    localStorage.setItem(
      KEY,
      JSON.stringify({
        ...d,
        sessions: [null, d.sessions[0], { ...d.sessions[0], id: 's2', reflection: 'bad' }],
        playlists: ['x', d.playlists[0]],
        parkedThoughts: [{ id: 1 }, d.parkedThoughts[0]],
      }),
    );
    const loaded = loadData();
    expect(loaded.sessions).toEqual(d.sessions);
    expect(loaded.playlists).toEqual(d.playlists);
    expect(loaded.parkedThoughts).toEqual(d.parkedThoughts);
  });
});
