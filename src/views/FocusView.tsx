import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { useApp } from '../state/AppContext'
import { useSpotify } from '../spotify/SpotifyProvider'
import { useShortcuts } from '../hooks/useShortcuts'
import Turntable from '../components/Turntable'
import SoftNote from '../components/SoftNote'
import ParkInput from '../components/ParkInput'
import { elapsedMs, formatMs, isRunning, remainingMs } from '../lib/timer'
import { turntableLabel } from '../lib/playlist'
import './views.css'

function hhmm(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
}

function awayText(ms: number): string {
  if (ms < 60_000) return 'You were away under a minute'
  return `You were away ${Math.ceil(ms / 60_000)} min`
}

// Keep clicks from moving keyboard focus onto the button.
const keep = (e: MouseEvent) => e.preventDefault()

export default function FocusView() {
  const { state, dispatch } = useApp()
  const spotify = useSpotify()
  const [now, setNow] = useState(() => Date.now())
  const [parking, setParking] = useState(false)
  const [note, setNote] = useState<{ key: number; text: string } | null>(null)
  const checkedIn = useRef<string | null>(null)
  const noteKey = useRef(0)
  const lastAwayRef = useRef<number | null>(null)

  const act = state.data.activeSession
  const { settings, playlists } = state.data
  const timer = act?.timer
  const left = timer ? remainingMs(timer, now) : 0
  const running = timer ? isRunning(timer) : false
  const confirming = state.confirmingEnd

  const showNote = (text: string) => setNote({ key: ++noteKey.current, text })

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    document.title = timer ? `${formatMs(left)} · Focus` : 'Help Me Focus'
    return () => {
      document.title = 'Help Me Focus'
    }
  }, [timer, left])

  // Halfway check-in, once per session.
  useEffect(() => {
    if (!act || !timer || !settings.checkInEnabled) return
    if (checkedIn.current === act.sessionId) return
    if (elapsedMs(timer, now) >= timer.durationMs / 2) {
      checkedIn.current = act.sessionId
      showNote('Still on it?')
    }
  }, [act, timer, settings.checkInEnabled, now])

  // Quiet note after returning to the tab.
  const lastAway = state.away.lastAwayMs
  useEffect(() => {
    if (lastAway !== null && lastAway !== lastAwayRef.current) showNote(awayText(lastAway))
    lastAwayRef.current = lastAway
  }, [lastAway])

  // One-time hint when only previews play.
  const needsHint = spotify.isPreview && !settings.previewHintSeen
  useEffect(() => {
    if (!needsHint) return
    showNote('Log into Spotify in this browser for full tracks.')
    dispatch({ type: 'UPDATE_SETTINGS', patch: { previewHintSeen: true } })
  }, [needsHint, dispatch])

  const togglePause = () => {
    dispatch({ type: 'TOGGLE_PAUSE', now: Date.now() })
    if (running) spotify.pause()
    else spotify.play()
  }

  useShortcuts(
    {
      n: () => setParking(true),
      ' ': togglePause,
      Escape: () => dispatch({ type: confirming ? 'CANCEL_END' : 'REQUEST_END' }),
      Enter: () => {
        if (confirming) dispatch({ type: 'CONFIRM_END', now: Date.now() })
      },
    },
    true,
  )

  if (!act || !timer) return null
  const playlist = playlists.find((p) => p.id === act.playlistId)

  return (
    <main className="focus">
      {note && <SoftNote key={note.key} text={note.text} />}
      <div className="focus__left">
        <div className="focus__clock">{formatMs(left)}</div>
        <div className="focus__task">{act.task}</div>
        <div className="focus__meta">
          session {act.cycleIndex} of {settings.longBreakEvery} ·{' '}
          {running ? `break at ${hhmm(now + left)}` : 'paused'}
        </div>
      </div>
      <div className="focus__right">
        <Turntable
          spinning={spotify.isPlaying}
          coverUrl={playlist?.coverUrl ?? null}
          label={turntableLabel(playlist?.title)}
        />
        <div className="focus__slot" ref={spotify.setSlot} />
      </div>
      {parking && (
        <ParkInput
          onSave={(text) => dispatch({ type: 'PARK', text, now: Date.now() })}
          onClose={() => setParking(false)}
        />
      )}
      <footer className="focus__hints">
        {confirming ? (
          <>
            <span>End session? Enter / Esc</span>
            <button type="button" onMouseDown={keep} onClick={() => dispatch({ type: 'CONFIRM_END', now: Date.now() })}>
              End session
            </button>
            <button type="button" onMouseDown={keep} onClick={() => dispatch({ type: 'CANCEL_END' })}>
              Keep going
            </button>
          </>
        ) : (
          <>
            <button type="button" onMouseDown={keep} onClick={() => setParking(true)}>
              [N] park a thought
            </button>
            <button type="button" onMouseDown={keep} onClick={togglePause}>
              [Space] {running ? 'pause' : 'resume'}
            </button>
            <button type="button" onMouseDown={keep} onClick={() => dispatch({ type: 'REQUEST_END' })}>
              [Esc] end
            </button>
          </>
        )}
      </footer>
    </main>
  )
}
