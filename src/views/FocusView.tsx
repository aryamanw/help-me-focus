import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { useApp } from '../state/AppContext'
import { useSpotify } from '../spotify/SpotifyProvider'
import { useShortcuts } from '../hooks/useShortcuts'
import SoftNote from '../components/SoftNote'
import ParkInput from '../components/ParkInput'
import CornerNav from '../components/CornerNav'
import TaskLine from '../components/TaskLine'
import ParkedChip from '../components/ParkedChip'
import MusicDeck from '../components/MusicDeck'
import RollingClock from '../components/RollingClock'
import { elapsedMs, formatMs, isRunning, remainingMs } from '../lib/timer'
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
  const [task, setTask] = useState('')
  const taskRef = useRef<HTMLInputElement>(null)
  const loadedUri = useRef<string | null>(null)

  const act = state.data.activeSession
  const { settings, playlists } = state.data
  const timer = act?.timer
  const idle = !act || !timer
  const left = timer ? remainingMs(timer, now) : settings.workMin * 60_000
  const running = timer ? isRunning(timer) : false
  const confirming = state.confirmingEnd
  const selected = playlists.find((p) => p.id === settings.lastPlaylistId) ?? null
  const shown = act ? playlists.find((p) => p.id === act.playlistId) ?? null : selected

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

  // Idle: point the embed at the remembered playlist (no autoplay), once per uri.
  const idleUri = idle ? selected?.uri : undefined
  const { load } = spotify
  useEffect(() => {
    if (idleUri && loadedUri.current !== idleUri) {
      loadedUri.current = idleUri
      load(idleUri)
    }
  }, [idleUri, load])

  const pick = (id: string | null) => {
    dispatch({ type: 'UPDATE_SETTINGS', patch: { lastPlaylistId: id } })
    const pl = playlists.find((p) => p.id === id)
    if (pl) {
      loadedUri.current = pl.uri
      spotify.load(pl.uri)
    } else {
      spotify.pause()
    }
  }

  const startSession = () => {
    dispatch({ type: 'START_SESSION', task: task.trim(), playlistId: selected?.id ?? null, now: Date.now() })
    if (selected) {
      spotify.load(selected.uri)
      spotify.play()
    } else {
      spotify.pause()
    }
    taskRef.current?.blur()
  }

  const togglePause = () => {
    dispatch({ type: 'TOGGLE_PAUSE', now: Date.now() })
    // Pausing always clears queued play; resuming plays only a still-existing playlist.
    const music = act ? playlists.find((p) => p.id === act.playlistId) : undefined
    if (running || !music) spotify.pause()
    else {
      // Explicit retry: load restarts a failed embed, play queues until ready.
      spotify.load(music.uri)
      spotify.play()
    }
  }

  useShortcuts(
    {
      n: () => setParking(true),
      t: () => taskRef.current?.focus(),
      ' ': idle ? startSession : togglePause,
      Escape: () => {
        if (!idle) dispatch({ type: confirming ? 'CANCEL_END' : 'REQUEST_END' })
      },
      Enter: () => {
        if (confirming) dispatch({ type: 'CONFIRM_END', now: Date.now() })
      },
    },
    true,
  )

  return (
    <main className="focus">
      {note && <SoftNote key={note.key} text={note.text} />}
      <CornerNav dimmed={!idle} />
      <div className="focus__left">
        <RollingClock className="focus__clock" text={formatMs(left)} rollKey={act?.sessionId ?? 'idle'} />
        <TaskLine
          idle={idle}
          value={act ? act.task : task}
          onChange={setTask}
          onSubmit={startSession}
          inputRef={taskRef}
        />
        {act ? (
          <div className="focus__meta">
            session {act.cycleIndex} of {settings.longBreakEvery} ·{' '}
            {running ? `break at ${hhmm(now + left)}` : 'paused'}
          </div>
        ) : (
          <button type="button" className="focus__meta focus__start" onMouseDown={keep} onClick={startSession}>
            space · start
          </button>
        )}
      </div>
      <MusicDeck playlist={shown} pickable={idle} selectedId={selected?.id ?? null} onPick={pick} />
      <ParkedChip />
      {parking && (
        <ParkInput
          onSave={(text) => dispatch({ type: 'PARK', text, now: Date.now() })}
          onClose={() => setParking(false)}
        />
      )}
      <footer className="focus__hints">
        {idle ? null : confirming ? (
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
