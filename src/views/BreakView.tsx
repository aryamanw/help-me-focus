import { useEffect, useState } from 'react'
import type { MouseEvent } from 'react'
import { useApp } from '../state/AppContext'
import { useSpotify } from '../spotify/SpotifyProvider'
import { useShortcuts } from '../hooks/useShortcuts'
import Turntable from '../components/Turntable'
import { formatMs, isRunning, remainingMs } from '../lib/timer'
import { turntableLabel } from '../lib/playlist'
import './views.css'

const keep = (e: MouseEvent) => e.preventDefault()

export default function BreakView() {
  const { state, dispatch } = useApp()
  const spotify = useSpotify()
  const [now, setNow] = useState(() => Date.now())

  const act = state.data.activeSession
  const timer = act?.timer
  const left = timer ? remainingMs(timer, now) : 0
  const running = timer ? isRunning(timer) : false
  const over = !!timer && left <= 0

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    document.title = timer && !over ? `${formatMs(left)} · Break` : 'Break'
    return () => {
      document.title = 'Help Me Focus'
    }
  }, [timer, over, left])

  const doContinue = () => dispatch({ type: 'CONTINUE', now: Date.now() })
  const togglePause = () => {
    if (over) return
    dispatch({ type: 'TOGGLE_PAUSE', now: Date.now() })
  }

  useShortcuts({ ' ': togglePause, Enter: doContinue }, true)

  if (!act || !timer) return null
  const playlist = state.data.playlists.find((p) => p.id === act.playlistId)
  const thoughts = state.data.parkedThoughts.filter((t) => t.sessionId === act.sessionId)

  return (
    <main className="break">
      <div className="break__glow" aria-hidden="true" />
      <div className="break__content">
        <div className="break__clock" aria-live="off">
          {over ? "Break's over" : formatMs(left)}
        </div>
        <div className="break__paused">{!over && !running ? 'paused' : ''}</div>
        <Turntable
          size={240}
          spinning={spotify.isPlaying}
          coverUrl={playlist?.coverUrl ?? null}
          label={turntableLabel(playlist?.title)}
        />
        <div className="break__slot" ref={spotify.setSlot} />
        <section className="break__thoughts" aria-label="Parked thoughts">
          {thoughts.length > 0 && (
            <>
              <ul>
                {thoughts.map((t) => (
                  <li key={t.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={t.done}
                        onChange={() => dispatch({ type: 'TOGGLE_THOUGHT', id: t.id })}
                      />
                      <span className={t.done ? 'is-done' : ''}>{t.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="break__note">Unchecked thoughts stay in your parked list.</p>
            </>
          )}
        </section>
        <div className="break__actions">
          <button type="button" className="primary" onMouseDown={keep} onClick={doContinue}>
            {act.task ? `Continue: ${act.task}` : 'Continue'}
          </button>
          <button type="button" onMouseDown={keep} onClick={() => dispatch({ type: 'SWITCH_TASK' })}>
            switch task
          </button>
          {!over && (
            <button
              type="button"
              onMouseDown={keep}
              onClick={() => dispatch({ type: 'SKIP_BREAK', now: Date.now() })}
            >
              start now
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
