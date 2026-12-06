import { useState } from 'react'
import { useApp } from '../state/AppContext'
import { INVALID_LINK_MSG, resolvePlaylist } from '../lib/playlist'

/** Shared "paste a Spotify link, save it, pick it" flow. */
export function usePlaylistAdd(onAdded: (id: string) => void) {
  const { dispatch } = useApp()
  const [link, setLinkState] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const setLink = (value: string) => {
    setLinkState(value)
    setError(null)
  }

  const add = async () => {
    setBusy(true)
    try {
      const r = await resolvePlaylist(link)
      if (!r.ok) {
        setError(r.error)
        return
      }
      dispatch({ type: 'ADD_PLAYLIST', playlist: r.playlist })
      onAdded(r.playlist.id)
      setLinkState('')
      setError(null)
    } catch {
      setError(INVALID_LINK_MSG)
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setLinkState('')
    setError(null)
  }

  return { link, setLink, error, busy, add, reset }
}
