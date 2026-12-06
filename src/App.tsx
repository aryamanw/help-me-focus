import { useEffect, useRef } from 'react'
import { AppProvider, useApp } from './state/AppContext'
import { SpotifyProvider, useSpotify } from './spotify/SpotifyProvider'
import StartView from './views/StartView'
import FocusView from './views/FocusView'
import ReflectionView from './views/ReflectionView'
import BreakView from './views/BreakView'
import HistoryView from './views/HistoryView'
import { SettingsPlaceholder } from './views/Placeholders'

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
      return <ReflectionView />
    case 'break':
      return <BreakView />
    case 'history':
      return <HistoryView />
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
