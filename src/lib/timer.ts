import type { Phase, Settings, TimerState } from './types';

export type { Phase, TimerState };

export function startTimer(phase: Phase, durationMs: number, now: number): TimerState {
  return { phase, durationMs, runningSince: now, accumulatedMs: 0 };
}

export function pauseTimer(t: TimerState, now: number): TimerState {
  if (t.runningSince === null) return t;
  return { ...t, runningSince: null, accumulatedMs: t.accumulatedMs + (now - t.runningSince) };
}

export function resumeTimer(t: TimerState, now: number): TimerState {
  if (t.runningSince !== null) return t;
  return { ...t, runningSince: now };
}

export function elapsedMs(t: TimerState, now: number): number {
  return t.accumulatedMs + (t.runningSince === null ? 0 : Math.max(0, now - t.runningSince));
}

export function remainingMs(t: TimerState, now: number): number {
  return Math.max(0, t.durationMs - elapsedMs(t, now));
}

/** Wall-clock time a running timer reaches its duration; null while paused. */
export function completionAt(t: TimerState): number | null {
  return t.runningSince === null ? null : t.runningSince + Math.max(0, t.durationMs - t.accumulatedMs);
}

export function isComplete(t: TimerState, now: number): boolean {
  return remainingMs(t, now) === 0;
}

export function isRunning(t: TimerState): boolean {
  return t.runningSince !== null;
}

export function nextBreak(
  cycleIndex: number,
  s: Settings,
): { phase: 'shortBreak' | 'longBreak'; durationMs: number } {
  if (cycleIndex % s.longBreakEvery === 0) {
    return { phase: 'longBreak', durationMs: s.longBreakMin * 60_000 };
  }
  return { phase: 'shortBreak', durationMs: s.shortBreakMin * 60_000 };
}

export function nextCycleIndex(cycleIndex: number, s: Settings): number {
  return cycleIndex >= s.longBreakEvery ? 1 : cycleIndex + 1;
}

export function formatMs(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}
