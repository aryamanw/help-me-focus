import { useMemo, useState } from 'react'
import { useApp } from '../state/AppContext'
import { useShortcuts } from '../hooks/useShortcuts'
import { summarize } from '../lib/history'
import './views.css'

function Bars({ title, rows }: { title: string; rows: { label: string; sessions: number; driftRate: number }[] }) {
  const shown = rows.filter((r) => r.sessions > 0)
  return (
    <section className="history__section">
      <h2>{title}</h2>
      {shown.map((r) => {
        const pct = Math.round(r.driftRate * 100)
        return (
          <div className="bar" key={r.label}>
            <span className="bar__name">{r.label}</span>
            <span className="bar__track">
              <span className="bar__fill" style={{ width: `${pct}%` }} />
            </span>
            <span className="bar__value">
              {pct}% · {r.sessions} {r.sessions === 1 ? 'session' : 'sessions'}
            </span>
          </div>
        )
      })}
    </section>
  )
}

function formatFocused(ms: number): string {
  const totalMin = Math.round(ms / 60_000)
  return `${Math.floor(totalMin / 60)}h ${totalMin % 60}m`
}

export default function HistoryView() {
  const { state, dispatch } = useApp()
  useShortcuts({ Escape: () => dispatch({ type: 'NAVIGATE', view: 'start' }) }, true)
  const sessions = state.data.sessions
  const [now] = useState(() => Date.now())
  const summary = useMemo(() => summarize(sessions, now), [sessions, now])
  const empty = summary.totalSessions === 0

  const tiles: [string, string][] = [
    ['Sessions', String(summary.totalSessions)],
    ['Focused', formatFocused(summary.focusedMs)],
    ['Completed', `${Math.round(summary.completionRate * 100)}%`],
    ['Avg away', `${Math.round(summary.avgAwayMs / 60_000)} min`],
  ]
  const r = summary.reflections

  return (
    <main className="history">
      <button type="button" onClick={() => dispatch({ type: 'NAVIGATE', view: 'start' })}>
        ← Back
      </button>
      <h1>History · last 30 days</h1>
      {empty ? (
        <p className="history__empty">No sessions yet. Your patterns will show up here.</p>
      ) : (
        <>
          <div className="history__tiles">
            {tiles.map(([label, value]) => (
              <div className="tile" key={label}>
                <div className="tile__value">{value}</div>
                <div className="tile__label">{label}</div>
              </div>
            ))}
          </div>
          <p className="history__reflections">
            Stayed {r.stayed} · Drifted a bit {r['drifted-bit']} · Drifted a lot {r['drifted-lot']} · Skipped{' '}
            {r.skipped}
          </p>
          <Bars
            title="Drift by time of day"
            rows={(['morning', 'afternoon', 'evening', 'night'] as const).map((p) => ({
              label: p[0].toUpperCase() + p.slice(1),
              ...summary.driftByDayPart[p],
            }))}
          />
          <Bars
            title="Drift by session length"
            rows={summary.driftByLength.map((l) => ({ label: `${l.plannedMinutes} min`, ...l }))}
          />
        </>
      )}
    </main>
  )
}
