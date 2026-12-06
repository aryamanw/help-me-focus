import { describe, it, expect } from 'vitest';
import { initialAway, onHidden, onVisible, AWAY_THRESHOLD_MS } from './away';

describe('away tracker', () => {
  it('uses a 5s threshold', () => {
    expect(AWAY_THRESHOLD_MS).toBe(5000);
  });

  it('ignores 4999ms absence', () => {
    let a = initialAway();
    a = onHidden(a, 1000, true);
    a = onVisible(a, 1000 + 4999);
    expect(a.awayCount).toBe(0);
    expect(a.awayMs).toBe(0);
    expect(a.lastAwayMs).toBe(null);
    expect(a.hiddenSince).toBe(null);
  });

  it('counts 5000ms absence', () => {
    let a = initialAway();
    a = onHidden(a, 1000, true);
    a = onVisible(a, 6000);
    expect(a.awayCount).toBe(1);
    expect(a.awayMs).toBe(5000);
    expect(a.lastAwayMs).toBe(5000);
    expect(a.hiddenSince).toBe(null);
  });

  it('ignores hide while timer paused', () => {
    let a = initialAway();
    a = onHidden(a, 0, false);
    expect(a.hiddenSince).toBe(null);
    a = onVisible(a, 60_000);
    expect(a.awayCount).toBe(0);
    expect(a.awayMs).toBe(0);
  });

  it('accumulates two absences', () => {
    let a = initialAway();
    a = onHidden(a, 0, true);
    a = onVisible(a, 10_000);
    a = onHidden(a, 20_000, true);
    a = onVisible(a, 27_000);
    expect(a.awayCount).toBe(2);
    expect(a.awayMs).toBe(17_000);
    expect(a.lastAwayMs).toBe(7000);
  });

  it('initialAway seeds persisted totals', () => {
    const a = initialAway(12_000, 3);
    expect(a).toEqual({ hiddenSince: null, awayMs: 12_000, awayCount: 3, lastAwayMs: null });
  });

  it('onVisible without a prior hide only clears lastAwayMs', () => {
    const seeded = { ...initialAway(1000, 1), lastAwayMs: 8000 };
    expect(onVisible(seeded, 99_000)).toEqual({ ...seeded, lastAwayMs: null });
  });
});
