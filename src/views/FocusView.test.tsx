import { useEffect } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppProvider, useApp } from '../state/AppContext'
import type { Action } from '../state/appReducer'
import FocusView from './FocusView'
import StartView from './StartView'

const spotify = vi.hoisted(() => ({
  isPlaying: false,
  isPreview: false,
  ready: true,
  failed: false,
  load: vi.fn(),
  play: vi.fn(),
  togglePlay: vi.fn(),
  pause: vi.fn(),
  setSlot: vi.fn(),
}))
vi.mock('../spotify/SpotifyProvider', () => ({ useSpotify: () => spotify }))

let send: (a: Action) => void = () => {}
let startOffsetMs = 0
let harnessPlaylistId: string | null = null
let settingsPatch: Record<string, boolean> = {}

function Harness() {
  const { state, dispatch } = useApp()
  send = dispatch
  useEffect(() => {
    dispatch({ type: 'UPDATE_SETTINGS', patch: settingsPatch })
    dispatch({
      type: 'START_SESSION',
      task: 'Write intro',
      playlistId: harnessPlaylistId,
      now: Date.now() - startOffsetMs,
    })
  }, [dispatch])
  if (state.view === 'focus') return <FocusView />
  if (state.view === 'reflection') return <h1>How did that go?</h1>
  return <StartView />
}

function setup() {
  render(
    <AppProvider>
      <Harness />
    </AppProvider>,
  )
}

describe('FocusView', () => {
  beforeEach(() => {
    localStorage.clear()
    spotify.isPlaying = false
    spotify.isPreview = false
    startOffsetMs = 0
    settingsPatch = {}
    harnessPlaylistId = null
    spotify.pause.mockClear()
    spotify.play.mockClear()
  })

  it('pressing N opens park input, Enter saves thought and closes it', async () => {
    const user = userEvent.setup()
    setup()
    await user.keyboard('n')
    const input = screen.getByLabelText('Park a thought')
    await user.type(input, 'buy milk{Enter}')
    expect(screen.queryByLabelText('Park a thought')).not.toBeInTheDocument()
    const saved = JSON.stringify(Object.values(localStorage))
    expect(saved).toContain('buy milk')
  })

  it('Esc shows end confirmation; Enter ends to reflection', async () => {
    const user = userEvent.setup()
    setup()
    await user.keyboard('{Escape}')
    expect(screen.getByText('End session? Enter / Esc')).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(screen.getByText('How did that go?')).toBeInTheDocument()
  })

  it('end-confirm buttons: End session goes to reflection', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: '[Esc] end' }))
    await user.click(screen.getByRole('button', { name: 'End session' }))
    expect(screen.getByText('How did that go?')).toBeInTheDocument()
  })

  it('end-confirm buttons: Keep going cancels', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: '[Esc] end' }))
    await user.click(screen.getByRole('button', { name: 'Keep going' }))
    expect(screen.queryByText('End session? Enter / Esc')).not.toBeInTheDocument()
  })

  it('turntable label gets the full playlist title', () => {
    localStorage.setItem(
      'help-me-focus',
      JSON.stringify({
        schemaVersion: 1,
        playlists: [{ id: 'p1', spotifyUrl: 'u', uri: 'spotify:playlist:p1', title: 'Deep Focus Classics', coverUrl: null }],
        parkedThoughts: [],
        sessions: [],
      }),
    )
    harnessPlaylistId = 'p1'
    setup()
    expect(screen.getByText('Deep Focus Classics')).toBeInTheDocument()
  })

  it('Esc twice cancels the confirmation', async () => {
    const user = userEvent.setup()
    setup()
    await user.keyboard('{Escape}{Escape}')
    expect(screen.queryByText('End session? Enter / Esc')).not.toBeInTheDocument()
  })

  it('Space toggles paused label and music', async () => {
    const user = userEvent.setup()
    setup()
    expect(screen.queryByText(/paused/)).not.toBeInTheDocument()
    await user.keyboard(' ')
    expect(screen.getByText(/paused/)).toBeInTheDocument()
    expect(spotify.pause).toHaveBeenCalled()
    await user.keyboard(' ')
    expect(screen.queryByText(/paused/)).not.toBeInTheDocument()
    expect(spotify.play).toHaveBeenCalled()
  })

  it('turntable spins when spotify isPlaying', () => {
    spotify.isPlaying = true
    setup()
    expect(screen.getByRole('img', { name: 'Turntable, playing' })).toBeInTheDocument()
  })

  it('shows the halfway check-in once elapsed passes half', () => {
    startOffsetMs = 13 * 60_000
    setup()
    expect(screen.getByText('Still on it?')).toBeInTheDocument()
  })

  it('does not show the check-in before halfway or when disabled', () => {
    setup()
    expect(screen.queryByText('Still on it?')).not.toBeInTheDocument()
  })

  it('does not show the check-in when disabled', () => {
    startOffsetMs = 13 * 60_000
    settingsPatch = { checkInEnabled: false }
    setup()
    expect(screen.queryByText('Still on it?')).not.toBeInTheDocument()
  })

  it('shows how long you were away after returning to the tab', () => {
    setup()
    const t = Date.now()
    act(() => send({ type: 'TAB_HIDDEN', now: t }))
    act(() => send({ type: 'TAB_VISIBLE', now: t + 6 * 60_000 - 1 }))
    expect(screen.getByText('You were away 6 min')).toBeInTheDocument()
  })

  it('shows the preview hint once and records it as seen', () => {
    spotify.isPreview = true
    setup()
    expect(
      screen.getByText('Log into Spotify in this browser for full tracks.'),
    ).toBeInTheDocument()
    expect(JSON.stringify(Object.values(localStorage))).toContain('\\"previewHintSeen\\":true')
  })
})
