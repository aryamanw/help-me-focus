import { useRef, useState } from 'react'
import { useSpotify } from '../spotify/SpotifyProvider'
import type { Playlist } from '../lib/types'
import { turntableLabel } from '../lib/playlist'
import Turntable from './Turntable'
import PlaylistPopover from './PlaylistPopover'

interface MusicDeckProps {
  playlist: Playlist | null
  /** Idle only: clicking the record opens the playlist picker. */
  pickable: boolean
  selectedId: string | null
  onPick: (id: string | null) => void
}

/** Turntable + the Spotify slot beneath it. Same DOM idle and running so the slot never moves. */
export default function MusicDeck({ playlist, pickable, selectedId, onPick }: MusicDeckProps) {
  const spotify = useSpotify()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const isOpen = open && pickable

  return (
    <div className="focus__right">
      <div className="focus__deck">
        <Turntable
          spinning={spotify.isPlaying}
          coverUrl={playlist?.coverUrl ?? null}
          label={turntableLabel(playlist?.title)}
        />
        {pickable && (
          <button
            ref={ref}
            type="button"
            className="focus__deck-btn"
            aria-label="Choose music"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpen((o) => !o)}
          />
        )}
        <PlaylistPopover
          open={isOpen}
          onClose={() => setOpen(false)}
          anchor="left"
          triggerRef={ref}
          value={selectedId}
          onPick={(id) => {
            onPick(id)
            setOpen(false)
          }}
        />
      </div>
      <div className="focus__slot" ref={spotify.setSlot} />
    </div>
  )
}
