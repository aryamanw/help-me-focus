import { useEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import { useApp } from '../state/AppContext'
import { playChime } from '../lib/chime'
import type { Reflection } from '../lib/types'
import './views.css'

const keep = (e: MouseEvent) => e.preventDefault()

const OPTIONS: { value: Reflection; label: string }[] = [
  { value: 'stayed', label: 'Stayed with it' },
  { value: 'drifted-bit', label: 'Drifted a bit' },
  { value: 'drifted-lot', label: 'Drifted a lot' },
]

export default function ReflectionView() {
  const { state, dispatch } = useApp()
  const chimed = useRef(false)
  const completed = state.pendingSession?.completed === true

  useEffect(() => {
    if (completed && !chimed.current) {
      chimed.current = true
      playChime()
    }
  }, [completed])

  const reflect = (reflection: Reflection | null) =>
    dispatch({ type: 'REFLECT', reflection, now: Date.now() })

  return (
    <main className="reflection">
      <h1>How did that go?</h1>
      <div className="reflection__choices">
        {OPTIONS.map((o) => (
          <button key={o.value} type="button" onMouseDown={keep} onClick={() => reflect(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
      <button type="button" className="reflection__skip" onMouseDown={keep} onClick={() => reflect(null)}>
        skip
      </button>
    </main>
  )
}
