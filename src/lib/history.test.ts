import { describe, expect, it } from 'vitest'
import { summarize } from './history'
import type { Reflection, SessionRecord } from './types'

const DAY = 86_400_000
const NOW = new Date(2026, 11, 5, 12).getTime()

function rec(over: Partial<SessionRecord> = {}): SessionRecord {
  const startedAt = over.startedAt ?? new Date(2026, 11, 4, 10).getTime()
  return {
    id: String(Math.random()),
    task: 't',
    startedAt,
    endedAt: startedAt + 25 * 60_000,
    plannedMinutes: 25,
    focusedMs: 25 * 60_000,
    completed: true,
    reflection: 'stayed' as Reflection | null,
    awayMs: 0,
    awayCount: 0,
    playlistId: null,
    ...over,
  }
}

describe('summarize', () => {
  it('excludes sessions older than 30 days', () => {
    const s = summarize(
      [rec({ startedAt: NOW - 31 * DAY }), rec({ startedAt: NOW - 29 * DAY }), rec({ startedAt: NOW - 30 * DAY })],
      NOW,
    )
    expect(s.totalSessions).toBe(2)
  })

  it('completionRate counts completed/total', () => {
    const s = summarize([rec(), rec({ completed: false }), rec(), rec({ completed: false })], NOW)
    expect(s.completionRate).toBe(0.5)
  })

  it('driftRate ignores skipped reflections', () => {
    const at = new Date(2026, 11, 4, 9).getTime()
    const s = summarize(
      [
        rec({ startedAt: at, reflection: 'stayed' }),
        rec({ startedAt: at, reflection: 'drifted-bit' }),
        rec({ startedAt: at, reflection: null }),
        rec({ startedAt: at, reflection: null }),
      ],
      NOW,
    )
    expect(s.driftByDayPart.morning).toEqual({ sessions: 4, driftRate: 0.5 })
    expect(s.reflections).toEqual({ stayed: 1, 'drifted-bit': 1, 'drifted-lot': 0, skipped: 2 })
    expect(s.driftByLength).toEqual([{ plannedMinutes: 25, sessions: 4, driftRate: 0.5 }])
  })

  it('hour 4 is night, hour 5 is morning', () => {
    const s = summarize(
      [
        rec({ startedAt: new Date(2026, 11, 4, 4).getTime() }),
        rec({ startedAt: new Date(2026, 11, 4, 5).getTime() }),
      ],
      NOW,
    )
    expect(s.driftByDayPart.night.sessions).toBe(1)
    expect(s.driftByDayPart.morning.sessions).toBe(1)
  })

  it('empty input gives zeros without NaN', () => {
    const s = summarize([], NOW)
    expect(s.totalSessions).toBe(0)
    expect(s.focusedMs).toBe(0)
    expect(s.completionRate).toBe(0)
    expect(s.avgAwayMs).toBe(0)
    expect(s.driftByLength).toEqual([])
    expect(s.driftByDayPart.evening).toEqual({ sessions: 0, driftRate: 0 })
  })
})
