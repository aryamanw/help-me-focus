import { useState } from 'react'
import { useApp } from '../state/AppContext'
import { INVALID_LINK_MSG, resolvePlaylist } from '../lib/playlist'

interface PlaylistPickerProps {
  value: string | null
  onChange: (id: string | null) => void
}

export default function PlaylistPicker({ value, onChange }: PlaylistPickerProps) {
  const { state, dispatch } = useApp()
  const [link, setLink] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const add = async () => {
    setBusy(true)
    try {
      const r = await resolvePlaylist(link)
      if (!r.ok) {
        setError(r.error)
        return
      }
      dispatch({ type: 'ADD_PLAYLIST', playlist: r.playlist })
      onChange(r.playlist.id)
      setLink('')
      setError(null)
    } catch {
      setError(INVALID_LINK_MSG)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="picker">
      <select
        aria-label="Playlist"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">No music</option>
        {state.data.playlists.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </select>
      <div className="picker__add">
        <input
          aria-label="Paste a Spotify playlist or album link"
          placeholder="Paste a Spotify playlist or album link"
          value={link}
          onChange={(e) => {
            setLink(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (link.trim() && !busy) void add()
            }
          }}
        />
        <button type="button" onClick={add} disabled={busy || !link.trim()}>
          Add
        </button>
      </div>
      {error && <p className="picker__error">{error}</p>}
    </div>
  )
}
