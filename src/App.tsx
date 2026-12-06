import { useEffect, useRef } from 'react'
import { AppProvider, useApp } from './state/AppContext'
import { SpotifyProvider, useSpotify } from './spotify/SpotifyProvider'
import StartView from './views/StartView'
import FocusView from './views/FocusView'
import {
  BreakPlaceholder,
  HistoryPlaceholder,
  ReflectionPlaceholder,
  SettingsPlaceholder,
} from './views/Placeholders'

function Views() {
  const { state } = useApp()
  const spotify = useSpotify()
  const loadedUri = useRef<string | null>(null)

  // After a reload, point the embed at the session's playlist (no autoplay).
  const playlistId = state.data.activeSession?.playlistId
  const uri = state.data.playlists.find((p) => p.id === playlistId)?.uri
  const { load } = spotify
  useEffect(() => {
    if (uri && loadedUri.current !== uri) {
      loadedUri.current = uri
      load(uri)
    }
  }, [uri, load])

  switch (state.view) {
    case 'start':
      return <StartView />
    case 'focus':
      return <FocusView />
    case 'reflection':
      return <ReflectionPlaceholder />
    case 'break':
      return <BreakPlaceholder />
    case 'history':
      return <HistoryPlaceholder />
    case 'settings':
      return <SettingsPlaceholder />
  }
}

export default function App() {
  return (
    <SpotifyProvider>
      <AppProvider>
        <Views />
      </AppProvider>
    </SpotifyProvider>
  )
}
