export interface AwayState {
  hiddenSince: number | null;
  awayMs: number;
  awayCount: number;
  lastAwayMs: number | null;
}

export const AWAY_THRESHOLD_MS = 5000;

export function initialAway(awayMs = 0, awayCount = 0): AwayState {
  return { hiddenSince: null, awayMs, awayCount, lastAwayMs: null };
}

export function onHidden(a: AwayState, now: number, timerRunning: boolean): AwayState {
  if (!timerRunning || a.hiddenSince !== null) return a;
  return { ...a, hiddenSince: now };
}

export function onVisible(a: AwayState, now: number): AwayState {
  if (a.hiddenSince === null) return { ...a, lastAwayMs: null };
  const absence = Math.max(0, now - a.hiddenSince);
  if (absence < AWAY_THRESHOLD_MS) {
    return { ...a, hiddenSince: null, lastAwayMs: null };
  }
  return {
    hiddenSince: null,
    awayMs: a.awayMs + absence,
    awayCount: a.awayCount + 1,
    lastAwayMs: absence,
  };
}
