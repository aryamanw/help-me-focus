import type { Reflection, SessionRecord } from './types'

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night'

export interface HistorySummary {
  totalSessions: number
  focusedMs: number
  completionRate: number
  reflections: Record<Reflection | 'skipped', number>
  avgAwayMs: number
  driftByDayPart: Record<DayPart, { sessions: number; driftRate: number }>
  driftByLength: { plannedMinutes: number; sessions: number; driftRate: number }[]
}

const DAY_MS = 86_400_000

export function dayPartOf(ts: number): DayPart {
  const h = new Date(ts).getHours()
  if (h >= 5 && h < 12) return 'morning'
  if (h >= 12 && h < 17) return 'afternoon'
  if (h >= 17 && h < 22) return 'evening'
  return 'night'
}

interface Tally {
  sessions: number
  rated: number
  drifted: number
}

const rate = (t: Tally) => (t.rated === 0 ? 0 : t.drifted / t.rated)

function add(t: Tally, r: SessionRecord) {
  t.sessions += 1
  if (r.reflection !== null) {
    t.rated += 1
    if (r.reflection !== 'stayed') t.drifted += 1
  }
}

export function summarize(sessions: SessionRecord[], now: number, days = 30): HistorySummary {
  const included = sessions.filter((s) => now - s.startedAt <= days * DAY_MS)
  const total = included.length

  const reflections: HistorySummary['reflections'] = {
    stayed: 0,
    'drifted-bit': 0,
    'drifted-lot': 0,
    skipped: 0,
  }
  const parts: Record<DayPart, Tally> = {
    morning: { sessions: 0, rated: 0, drifted: 0 },
    afternoon: { sessions: 0, rated: 0, drifted: 0 },
    evening: { sessions: 0, rated: 0, drifted: 0 },
    night: { sessions: 0, rated: 0, drifted: 0 },
  }
  const lengths = new Map<number, Tally>()
  let focusedMs = 0
  let awayMs = 0
  let completed = 0

  for (const s of included) {
    focusedMs += s.focusedMs
    awayMs += s.awayMs
    if (s.completed) completed += 1
    reflections[s.reflection ?? 'skipped'] += 1
    add(parts[dayPartOf(s.startedAt)], s)
    let lt = lengths.get(s.plannedMinutes)
    if (!lt) {
      lt = { sessions: 0, rated: 0, drifted: 0 }
      lengths.set(s.plannedMinutes, lt)
    }
    add(lt, s)
  }

  const driftByDayPart = {} as HistorySummary['driftByDayPart']
  for (const p of Object.keys(parts) as DayPart[]) {
    driftByDayPart[p] = { sessions: parts[p].sessions, driftRate: rate(parts[p]) }
  }

  return {
    totalSessions: total,
    focusedMs,
    completionRate: total === 0 ? 0 : completed / total,
    reflections,
    avgAwayMs: total === 0 ? 0 : awayMs / total,
    driftByDayPart,
    driftByLength: [...lengths.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([plannedMinutes, t]) => ({ plannedMinutes, sessions: t.sessions, driftRate: rate(t) })),
  }
}
