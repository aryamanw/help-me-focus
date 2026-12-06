import { describe, expect, it } from 'vitest';
import { appReducer, initialState } from './appReducer';
import type { Action, AppState } from './appReducer';
import { DEFAULT_SETTINGS, loadData, saveData } from '../lib/storage';
import { remainingMs, isRunning } from '../lib/timer';
import type { AppData } from '../lib/types';

const emptyData = (): AppData => ({
  schemaVersion: 1,
  settings: { ...DEFAULT_SETTINGS },
  playlists: [],
  parkedThoughts: [],
  sessions: [],
  activeSession: null,
});
const MIN = 60_000;
const T0 = 1_000_000;
const run = (s: AppState, ...as: Action[]) => as.reduce(appReducer, s);
const start = () =>
  run(initialState(emptyData(), T0), { type: 'START_SESSION', task: 'write', playlistId: 'p1', now: T0 });
const toBreak = (s: AppState, at: number) =>
  run(s, { type: 'TICK', now: at }, { type: 'REFLECT', reflection: 'stayed', now: at });

describe('appReducer', () => {
  it('START_SESSION begins a running 25 min work timer', () => {
    const s = start();
    const a = s.data.activeSession!;
    expect(s.view).toBe('focus');
    expect(a.cycleIndex).toBe(1);
    expect(a.timer).toMatchObject({ phase: 'work', durationMs: 25 * MIN, runningSince: T0 });
    expect(a.sessionId).toMatch(/\S/);
  });

  it('TICK past 25 min goes to reflection with a completed pending session', () => {
    const s = run(start(), { type: 'TICK', now: T0 + 25 * MIN });
    expect(s.view).toBe('reflection');
    expect(s.pendingSession).toMatchObject({ completed: true, focusedMs: 25 * MIN, plannedMinutes: 25 });
  });

  it('TICK before completion changes nothing', () => {
    const s = start();
    expect(run(s, { type: 'TICK', now: T0 + MIN })).toBe(s);
  });

  it('REFLECT saves the session and starts a short break', () => {
    const s = toBreak(start(), T0 + 25 * MIN);
    expect(s.view).toBe('break');
    expect(s.pendingSession).toBeNull();
    expect(s.data.sessions).toHaveLength(1);
    expect(s.data.sessions[0].reflection).toBe('stayed');
    expect(s.data.activeSession!.timer).toMatchObject({ phase: 'shortBreak', durationMs: 5 * MIN });
  });

  it('REFLECT(null) saves reflection null', () => {
    const s = run(start(), { type: 'TICK', now: T0 + 25 * MIN }, { type: 'REFLECT', reflection: null, now: T0 + 25 * MIN });
    expect(s.data.sessions[0].reflection).toBeNull();
  });

  it('session 4 gets a long break and CONTINUE wraps to cycle 1', () => {
    let s = start();
    let t = T0;
    for (let i = 0; i < 3; i++) {
      t += 25 * MIN;
      s = toBreak(s, t);
      t += 5 * MIN;
      s = run(s, { type: 'CONTINUE', now: t });
    }
    expect(s.data.activeSession!.cycleIndex).toBe(4);
    t += 25 * MIN;
    s = toBreak(s, t);
    expect(s.data.activeSession!.timer).toMatchObject({ phase: 'longBreak', durationMs: 15 * MIN });
    s = run(s, { type: 'CONTINUE', now: t + MIN });
    expect(s.data.activeSession!.cycleIndex).toBe(1);
  });

  it('CONTINUE keeps the task, increments cycle, issues a new sessionId', () => {
    const first = start();
    const s = run(toBreak(first, T0 + 25 * MIN), { type: 'CONTINUE', now: T0 + 26 * MIN });
    const a = s.data.activeSession!;
    expect(s.view).toBe('focus');
    expect(a.task).toBe('write');
    expect(a.cycleIndex).toBe(2);
    expect(a.sessionId).not.toBe(first.data.activeSession!.sessionId);
    expect(a.timer).toMatchObject({ phase: 'work', runningSince: T0 + 26 * MIN, accumulatedMs: 0 });
  });

  it('SKIP_BREAK behaves like CONTINUE', () => {
    const s = run(toBreak(start(), T0 + 25 * MIN), { type: 'SKIP_BREAK', now: T0 + 26 * MIN });
    expect(s.view).toBe('focus');
    expect(s.data.activeSession!.cycleIndex).toBe(2);
  });

  it('SWITCH_TASK clears the session and returns to start', () => {
    const s = run(toBreak(start(), T0 + 25 * MIN), { type: 'SWITCH_TASK' });
    expect(s.view).toBe('start');
    expect(s.data.activeSession).toBeNull();
  });

  it('REQUEST_END / CANCEL_END toggle confirmingEnd', () => {
    const s = run(start(), { type: 'REQUEST_END' });
    expect(s.confirmingEnd).toBe(true);
    expect(run(s, { type: 'CANCEL_END' }).confirmingEnd).toBe(false);
  });

  it('CONFIRM_END at 10 min saves an incomplete session via reflection', () => {
    const s = run(start(), { type: 'REQUEST_END' }, { type: 'CONFIRM_END', now: T0 + 10 * MIN });
    expect(s.view).toBe('reflection');
    expect(s.confirmingEnd).toBe(false);
    expect(s.pendingSession).toMatchObject({ completed: false, focusedMs: 10 * MIN, endedAt: T0 + 10 * MIN });
    const after = run(s, { type: 'REFLECT', reflection: 'drifted-bit', now: T0 + 10 * MIN });
    expect(after.view).toBe('break');
    expect(after.data.sessions[0].completed).toBe(false);
  });

  it('paused time does not count toward focusedMs', () => {
    const s = run(
      start(),
      { type: 'TOGGLE_PAUSE', now: T0 + 5 * MIN },
      { type: 'TOGGLE_PAUSE', now: T0 + 15 * MIN },
      { type: 'CONFIRM_END', now: T0 + 20 * MIN },
    );
    expect(s.pendingSession!.focusedMs).toBe(10 * MIN);
  });

  it('PARK adds a not-done thought linked to the current session', () => {
    const s = run(start(), { type: 'PARK', text: ' email Sam ', now: T0 + 1000 });
    expect(s.data.parkedThoughts).toHaveLength(1);
    expect(s.data.parkedThoughts[0]).toMatchObject({
      text: 'email Sam',
      done: false,
      sessionId: s.data.activeSession!.sessionId,
      createdAt: T0 + 1000,
    });
    const id = s.data.parkedThoughts[0].id;
    expect(run(s, { type: 'TOGGLE_THOUGHT', id }).data.parkedThoughts[0].done).toBe(true);
  });

  it('a 6 s tab-away while running is counted and carried into the saved session', () => {
    const s = run(
      start(),
      { type: 'TAB_HIDDEN', now: T0 + 60_000 },
      { type: 'TAB_VISIBLE', now: T0 + 66_000 },
    );
    expect(s.data.activeSession!.awayMs).toBe(6000);
    expect(s.data.activeSession!.awayCount).toBe(1);
    expect(s.away.lastAwayMs).toBe(6000);
    const saved = toBreak(s, T0 + 25 * MIN);
    expect(saved.data.sessions[0]).toMatchObject({ awayMs: 6000, awayCount: 1 });
  });

  it('a 3 s tab-away is ignored, and away while paused is not tracked', () => {
    const quick = run(start(), { type: 'TAB_HIDDEN', now: T0 + 1000 }, { type: 'TAB_VISIBLE', now: T0 + 4000 });
    expect(quick.data.activeSession!.awayMs).toBe(0);
    const paused = run(
      start(),
      { type: 'TOGGLE_PAUSE', now: T0 + 1000 },
      { type: 'TAB_HIDDEN', now: T0 + 2000 },
      { type: 'TAB_VISIBLE', now: T0 + 20_000 },
    );
    expect(paused.data.activeSession!.awayMs).toBe(0);
  });

  it('initialState restores a running session paused with remaining time preserved', () => {
    const running = start().data;
    const saved = { ...running, activeSession: { ...running.activeSession!, savedAt: T0 + 10 * MIN } };
    const s = initialState(saved, T0 + 3 * 60 * MIN);
    const t = s.data.activeSession!.timer;
    expect(s.view).toBe('focus');
    expect(isRunning(t)).toBe(false);
    expect(remainingMs(t, T0 + 99 * 60 * MIN)).toBe(15 * MIN);
  });

  it('initialState falls back to load time when savedAt is missing', () => {
    const running = start().data;
    const legacy = { ...running, activeSession: { ...running.activeSession!, savedAt: undefined as unknown as number } };
    const t = initialState(legacy, T0 + 10 * MIN).data.activeSession!.timer;
    expect(remainingMs(t, T0 + 99 * MIN)).toBe(15 * MIN);
  });

  it('initialState restores a break session to the break view', () => {
    const data = toBreak(start(), T0 + 25 * MIN).data;
    expect(initialState(data, T0 + 26 * MIN).view).toBe('break');
  });

  it('break finishing stays on break with the timer stopped at 0', () => {
    const s = run(toBreak(start(), T0 + 25 * MIN), { type: 'TICK', now: T0 + 31 * MIN });
    expect(s.view).toBe('break');
    const t = s.data.activeSession!.timer;
    expect(isRunning(t)).toBe(false);
    expect(remainingMs(t, T0 + 99 * MIN)).toBe(0);
  });

  it('NAVIGATE is ignored during focus, reflection and break', () => {
    const focus = start();
    expect(run(focus, { type: 'NAVIGATE', view: 'history' })).toBe(focus);
    const refl = run(focus, { type: 'TICK', now: T0 + 25 * MIN });
    expect(run(refl, { type: 'NAVIGATE', view: 'settings' })).toBe(refl);
    const br = run(refl, { type: 'REFLECT', reflection: null, now: T0 + 25 * MIN });
    expect(run(br, { type: 'NAVIGATE', view: 'history' })).toBe(br);
  });

  it('ending while tabbed away folds the in-progress absence into the session', () => {
    const s = run(start(), { type: 'TAB_HIDDEN', now: T0 + MIN }, { type: 'CONFIRM_END', now: T0 + 2 * MIN });
    expect(s.pendingSession).toMatchObject({ awayMs: MIN, awayCount: 1 });
  });

  it('settings, playlists, import and navigation', () => {
    let s = initialState(emptyData(), T0);
    s = run(s, { type: 'UPDATE_SETTINGS', patch: { workMin: 50 } });
    expect(s.data.settings.workMin).toBe(50);
    const pl = { id: 'x', spotifyUrl: 'u', uri: 'spotify:playlist:x', title: 't', coverUrl: null };
    s = run(s, { type: 'ADD_PLAYLIST', playlist: pl });
    expect(s.data.playlists).toHaveLength(1);
    s = run(s, { type: 'REMOVE_PLAYLIST', id: 'x' });
    expect(s.data.playlists).toHaveLength(0);
    expect(run(s, { type: 'NAVIGATE', view: 'history' }).view).toBe('history');
    expect(run(s, { type: 'IMPORT', data: emptyData() }).view).toBe('start');
  });

  it('START_SESSION with empty task starts focus with task ""', () => {
    const s = run(initialState(emptyData(), T0), { type: 'START_SESSION', task: '  ', playlistId: null, now: T0 });
    expect(s.view).toBe('focus');
    expect(s.data.activeSession!.task).toBe('');
  });

  it('PARK while idle adds thought with sessionId ""', () => {
    const s = run(initialState(emptyData(), T0), { type: 'PARK', text: ' later ', now: T0 });
    expect(s.data.parkedThoughts).toHaveLength(1);
    expect(s.data.parkedThoughts[0]).toMatchObject({ text: 'later', sessionId: '', done: false });
  });

  it('REMOVE_PLAYLIST clears matching lastPlaylistId only', () => {
    let s = run(initialState(emptyData(), T0), { type: 'UPDATE_SETTINGS', patch: { lastPlaylistId: 'x' } });
    expect(s.data.settings.lastPlaylistId).toBe('x');
    expect(run(s, { type: 'REMOVE_PLAYLIST', id: 'y' }).data.settings.lastPlaylistId).toBe('x');
    s = run(s, { type: 'REMOVE_PLAYLIST', id: 'x' });
    expect(s.data.settings.lastPlaylistId).toBeNull();
  });

  describe('ended sessions before reflection', () => {
    const reload = (s: AppState, at: number) => {
      localStorage.clear();
      const a = s.data.activeSession!;
      saveData({ ...s.data, activeSession: { ...a, savedAt: at } });
      return initialState(loadData(), at + 5_000);
    };

    it('restores a manually ended session before reflection exactly once', () => {
      const end = T0 + 5 * MIN;
      const ended = run(start(), { type: 'CONFIRM_END', now: end });
      expect(ended.data.sessions).toHaveLength(1);
      const restored = reload(ended, end);
      expect(restored.view).toBe('reflection');
      expect(restored.data.sessions).toHaveLength(1);
      expect(restored.pendingSession).toMatchObject({
        completed: false,
        focusedMs: 5 * MIN,
        endedAt: end,
      });
    });

    it('restores a naturally completed session before reflection', () => {
      const end = T0 + 25 * MIN;
      const restored = reload(run(start(), { type: 'TICK', now: end }), end);
      expect(restored.view).toBe('reflection');
      expect(restored.data.sessions).toHaveLength(1);
      expect(restored.pendingSession).toMatchObject({ completed: true, focusedMs: 25 * MIN, endedAt: end });
    });

    it('reflecting after reload updates the single record and starts a break', () => {
      const end = T0 + 5 * MIN;
      const restored = reload(run(start(), { type: 'CONFIRM_END', now: end }), end);
      const done = run(restored, { type: 'REFLECT', reflection: 'stayed', now: end + MIN });
      expect(done.view).toBe('break');
      expect(done.data.sessions).toHaveLength(1);
      expect(done.data.sessions[0]).toMatchObject({ reflection: 'stayed', endedAt: end, completed: false });
      const skipped = run(restored, { type: 'REFLECT', reflection: null, now: end + MIN });
      expect(skipped.data.sessions).toHaveLength(1);
      expect(skipped.data.sessions[0].reflection).toBeNull();
    });

    it('repeated ticks, reflects and reloads never duplicate the record', () => {
      const end = T0 + 25 * MIN;
      let s = run(start(), { type: 'TICK', now: end }, { type: 'TICK', now: end + 1000 });
      s = reload(reload(s, end), end + 10_000);
      s = run(s, { type: 'TICK', now: end + 20_000 }, { type: 'REFLECT', reflection: 'stayed', now: end + 20_000 });
      s = run(s, { type: 'REFLECT', reflection: 'drifted-bit', now: end + 30_000 });
      expect(s.data.sessions).toHaveLength(1);
      expect(s.data.sessions[0].reflection).toBe('stayed');
    });

    it('keeps away totals on the active session when the session ends', () => {
      const s = run(start(), { type: 'TAB_HIDDEN', now: T0 + MIN }, { type: 'CONFIRM_END', now: T0 + 2 * MIN });
      expect(s.data.activeSession).toMatchObject({ awayMs: MIN, awayCount: 1 });
      expect(s.data.sessions[0]).toMatchObject({ awayMs: MIN, awayCount: 1 });
    });
  });

  describe('deadline-bounded accounting', () => {
    const expected = { focusedMs: 25 * MIN, awayMs: 24 * MIN, endedAt: T0 + 25 * MIN };
    const late = T0 + 120 * MIN;
    const hidden = { type: 'TAB_HIDDEN', now: T0 + MIN } as const;

    it('caps a delayed completion at minute 25 in both event orders', () => {
      const a = run(start(), hidden, { type: 'TICK', now: late }, { type: 'TAB_VISIBLE', now: late });
      expect(a.pendingSession).toMatchObject({ ...expected, completed: true });
      const b = run(start(), hidden, { type: 'TAB_VISIBLE', now: late }, { type: 'TICK', now: late });
      expect(b.pendingSession).toMatchObject({ ...expected, completed: true });
      expect(b.data.activeSession).toMatchObject({ awayMs: 24 * MIN, awayCount: 1 });
    });

    it('caps with a pause/resume offset', () => {
      const pre = run(
        start(),
        { type: 'TOGGLE_PAUSE', now: T0 + 5 * MIN },
        { type: 'TOGGLE_PAUSE', now: T0 + 15 * MIN },
        { type: 'TAB_HIDDEN', now: T0 + 16 * MIN },
      );
      const end = T0 + 35 * MIN;
      const a = run(pre, { type: 'TICK', now: late }, { type: 'TAB_VISIBLE', now: late });
      const b = run(pre, { type: 'TAB_VISIBLE', now: late }, { type: 'TICK', now: late });
      for (const s of [a, b]) {
        expect(s.pendingSession).toMatchObject({
          focusedMs: 25 * MIN, awayMs: end - (T0 + 16 * MIN), endedAt: end, completed: true,
        });
      }
    });

    it('early end keeps its timestamp and is not completed; end at the deadline is natural', () => {
      const early = run(start(), { type: 'CONFIRM_END', now: T0 + 10 * MIN });
      expect(early.pendingSession).toMatchObject({ endedAt: T0 + 10 * MIN, completed: false, focusedMs: 10 * MIN });
      const exact = run(start(), { type: 'CONFIRM_END', now: T0 + 25 * MIN });
      expect(exact.pendingSession).toMatchObject({ endedAt: T0 + 25 * MIN, completed: true });
      const lateEnd = run(start(), { type: 'CONFIRM_END', now: late });
      expect(lateEnd.pendingSession).toMatchObject({ endedAt: T0 + 25 * MIN, completed: true });
    });

    it('reloading a timer expired at its checkpoint uses its deadline and adds no closed time', () => {
      localStorage.clear();
      const a = start().data.activeSession!;
      saveData({ ...emptyData(), activeSession: { ...a, savedAt: late } });
      const r = initialState(loadData(), late + 10 * MIN);
      expect(r.view).toBe('reflection');
      expect(r.data.sessions).toHaveLength(1);
      expect(r.pendingSession).toMatchObject({
        focusedMs: 25 * MIN, completed: true, awayMs: 0, endedAt: T0 + 25 * MIN,
      });
      expect(r.data.activeSession!.timer.accumulatedMs).toBe(25 * MIN);
    });
  });
  describe('ongoing absence across reload', () => {
    const save = (s: AppState, savedAt: number): AppData => {
      saveData({ ...s.data, activeSession: { ...s.data.activeSession!, savedAt } });
      return loadData();
    };
    const hiddenAtOne = () => run(start(), { type: 'TAB_HIDDEN', now: T0 + MIN });

    it('restores nine saved minutes away and clears the open interval', () => {
      const s = hiddenAtOne();
      expect(s.data.activeSession!.hiddenSince).toBe(T0 + MIN);
      const restored = initialState(save(s, T0 + 10 * MIN), T0 + 70 * MIN);
      expect(restored.away).toMatchObject({ awayMs: 9 * MIN, awayCount: 1, hiddenSince: null });
      expect(restored.data.activeSession).toMatchObject({ awayMs: 9 * MIN, awayCount: 1, hiddenSince: null });
      expect(isRunning(restored.data.activeSession!.timer)).toBe(false);
    });

    it('counts the absence once across repeated reloads', () => {
      const first = initialState(save(hiddenAtOne(), T0 + 10 * MIN), T0 + 70 * MIN);
      const second = initialState(save(first, T0 + 80 * MIN), T0 + 200 * MIN);
      expect(second.away).toMatchObject({ awayMs: 9 * MIN, awayCount: 1, hiddenSince: null });
      expect(second.data.activeSession).toMatchObject({ awayMs: 9 * MIN, awayCount: 1 });
    });

    it('closes the absence at load time when that precedes the save', () => {
      const s = initialState(save(hiddenAtOne(), T0 + 10 * MIN), T0 + 5 * MIN);
      expect(s.away.awayMs).toBe(4 * MIN);
    });

    it('applies the five-second threshold to a restored absence', () => {
      const at = (ms: number) => initialState(save(hiddenAtOne(), T0 + MIN + ms), T0 + 99 * MIN).away;
      expect(at(4_999)).toMatchObject({ awayMs: 0, awayCount: 0, hiddenSince: null });
      expect(at(5_000)).toMatchObject({ awayMs: 5_000, awayCount: 1, hiddenSince: null });
    });

    it('closes at the work deadline when the saved timer already expired', () => {
      const s = initialState(save(hiddenAtOne(), T0 + 40 * MIN), T0 + 90 * MIN);
      expect(s.view).toBe('reflection');
      expect(s.pendingSession).toMatchObject({ awayMs: 24 * MIN, awayCount: 1, endedAt: T0 + 25 * MIN });
    });

    it('pausing while hidden stops the absence and excludes paused time', () => {
      const s = run(
        hiddenAtOne(),
        { type: 'TOGGLE_PAUSE', now: T0 + 3 * MIN },
        { type: 'TOGGLE_PAUSE', now: T0 + 13 * MIN },
        { type: 'TAB_VISIBLE', now: T0 + 14 * MIN },
      );
      expect(s.away.hiddenSince).toBeNull();
      expect(s.data.activeSession).toMatchObject({ awayMs: 2 * MIN, awayCount: 1, hiddenSince: null });
    });

    it('keeps away totals on the record when reloading into Reflection', () => {
      const s = run(hiddenAtOne(), { type: 'CONFIRM_END', now: T0 + 5 * MIN });
      const restored = initialState(save(s, T0 + 5 * MIN), T0 + 9 * MIN);
      expect(restored.view).toBe('reflection');
      expect(restored.pendingSession).toMatchObject({ awayMs: 4 * MIN, awayCount: 1 });
      expect(restored.data.activeSession).toMatchObject({ awayMs: 4 * MIN, awayCount: 1, hiddenSince: null });
    });
  });

});
