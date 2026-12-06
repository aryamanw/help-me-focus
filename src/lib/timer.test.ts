import { describe, it, expect } from 'vitest';
import {
  startTimer, pauseTimer, resumeTimer, elapsedMs, remainingMs,
  isComplete, isRunning, nextBreak, nextCycleIndex, formatMs, completionAt,
} from './timer';
import type { Settings } from './types';

const MIN = 60_000;
const settings: Settings = {
  workMin: 25, shortBreakMin: 5, longBreakMin: 15, longBreakEvery: 4,
  checkInEnabled: true, awayTrackingEnabled: true, previewHintSeen: false, lastPlaylistId: null,
};

describe('timer', () => {
  it('elapsed excludes paused time', () => {
    let t = startTimer('work', 25 * MIN, 0);
    t = pauseTimer(t, 60_000);
    t = resumeTimer(t, 120_000);
    expect(elapsedMs(t, 180_000)).toBe(120_000);
  });

  it('completes after backgrounded tab', () => {
    const t = startTimer('work', 25 * MIN, 0);
    expect(isComplete(t, 25 * MIN + 1)).toBe(true);
    expect(remainingMs(t, 25 * MIN + 1)).toBe(0);
  });

  it('nextBreak: cycles 1-3 short, 4 long', () => {
    for (const c of [1, 2, 3]) {
      expect(nextBreak(c, settings)).toEqual({ phase: 'shortBreak', durationMs: 300_000 });
    }
    expect(nextBreak(4, settings)).toEqual({ phase: 'longBreak', durationMs: 900_000 });
  });

  it('nextBreak honors custom settings', () => {
    const s = { ...settings, longBreakEvery: 2, shortBreakMin: 3, longBreakMin: 20 };
    expect(nextBreak(1, s)).toEqual({ phase: 'shortBreak', durationMs: 3 * MIN });
    expect(nextBreak(2, s)).toEqual({ phase: 'longBreak', durationMs: 20 * MIN });
  });

  it('nextCycleIndex wraps', () => {
    expect(nextCycleIndex(4, settings)).toBe(1);
    expect(nextCycleIndex(2, settings)).toBe(3);
  });

  it('formatMs', () => {
    expect(formatMs(872_000)).toBe('14:32');
    expect(formatMs(0)).toBe('0:00');
    expect(formatMs(1)).toBe('0:01');
  });

  it('pause when already paused is a no-op', () => {
    const t = pauseTimer(startTimer('work', MIN, 0), 1000);
    expect(pauseTimer(t, 5000)).toEqual(t);
    expect(isRunning(t)).toBe(false);
  });

  it('resume when running is a no-op', () => {
    const t = startTimer('work', MIN, 0);
    expect(resumeTimer(t, 5000)).toEqual(t);
    expect(isRunning(t)).toBe(true);
  });

  it('completionAt is null when paused, else the deadline', () => {
    const t = startTimer('work', 25 * MIN, 1000);
    expect(completionAt(t)).toBe(1000 + 25 * MIN);
    expect(completionAt(pauseTimer(t, 1000 + 10 * MIN))).toBeNull();
    const resumed = resumeTimer(pauseTimer(t, 1000 + 10 * MIN), 50 * MIN);
    expect(completionAt(resumed)).toBe(50 * MIN + 15 * MIN);
    expect(completionAt({ ...t, accumulatedMs: 30 * MIN })).toBe(1000);
  });
});
