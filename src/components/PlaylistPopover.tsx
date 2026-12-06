import { useEffect } from 'react'
import { useApp } from '../state/AppContext'
import type { RefObject } from 'react'
import Popover from './Popover'
import { usePlaylistAdd } from './usePlaylistAdd'

interface PlaylistPopoverProps {
  open: boolean
  onClose: () => void
  value: string | null
  onPick: (id: string | null) => void
  anchor?: 'right' | 'left'
  triggerRef?: RefObject<HTMLElement | null>
}

export default function PlaylistPopover({ open, onClose, value, onPick, anchor = 'right', triggerRef }: PlaylistPopoverProps) {
  const { state } = useApp()
  const { link, setLink, error, busy, add, reset } = usePlaylistAdd(onPick)

  useEffect(() => {
    if (!open) reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  return (
    <Popover open={open} onClose={onClose} anchor={anchor} triggerRef={triggerRef} label="Playlists">
      <ul className="popover__list">
        {state.data.playlists.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className="popover__item"
              aria-current={p.id === value ? 'true' : undefined}
              onClick={() => onPick(p.id)}
            >
              <span className="popover__mark" aria-hidden="true">
                {p.id === value ? '●' : ''}
              </span>
              {p.title}
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            className="popover__item"
            aria-current={value === null ? 'true' : undefined}
            onClick={() => onPick(null)}
          >
            <span className="popover__mark" aria-hidden="true">
              {value === null ? '●' : ''}
            </span>
            No music
          </button>
        </li>
      </ul>
      <div className="popover__add">
        <input
          aria-label="Paste a Spotify link"
          placeholder="Paste a Spotify link"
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
      {error && <p className="popover__error">{error}</p>}
    </Popover>
  )
}
