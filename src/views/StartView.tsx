import { useState } from 'react'
import type { FormEvent } from 'react'
import { useApp } from '../state/AppContext'
import { useSpotify } from '../spotify/SpotifyProvider'
import PlaylistPicker from '../components/PlaylistPicker'
import ParkedList from '../components/ParkedList'
import './views.css'

export default function StartView() {
  const { state, dispatch } = useApp()
  const spotify = useSpotify()
  const [task, setTask] = useState('')
  const [playlistId, setPlaylistId] = useState<string | null>(
    state.data.playlists[0]?.id ?? null,
  )

  const canStart = task.trim().length > 0

  const start = (e: FormEvent) => {
    e.preventDefault()
    if (!canStart) return
    dispatch({ type: 'START_SESSION', task: task.trim(), playlistId, now: Date.now() })
    const pl = state.data.playlists.find((p) => p.id === playlistId)
    if (pl) {
      spotify.load(pl.uri)
      spotify.play()
    } else {
      spotify.pause()
    }
  }

  return (
    <main className="start">
      <form className="start__card" onSubmit={start}>
        <h1>What are you doing right now?</h1>
        <input
          autoFocus
          aria-label="Task"
          placeholder="One thing"
          value={task}
          onChange={(e) => setTask(e.target.value)}
        />
        <PlaylistPicker value={playlistId} onChange={setPlaylistId} />
        <button type="submit" className="primary" disabled={!canStart}>
          Start
        </button>
        <ParkedList />
      </form>
      <footer className="start__links">
        <button type="button" onClick={() => dispatch({ type: 'NAVIGATE', view: 'history' })}>
          History
        </button>
        <button type="button" onClick={() => dispatch({ type: 'NAVIGATE', view: 'settings' })}>
          Settings
        </button>
      </footer>
    </main>
  )
}
