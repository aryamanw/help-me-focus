import { useApp } from '../state/AppContext'
import { usePlaylistAdd } from './usePlaylistAdd'

interface PlaylistPickerProps {
  value: string | null
  onChange: (id: string | null) => void
}

export default function PlaylistPicker({ value, onChange }: PlaylistPickerProps) {
  const { state } = useApp()
  const { link, setLink, error, busy, add } = usePlaylistAdd(onChange)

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
          onChange={(e) => setLink(e.target.value)}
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
