import { useEffect } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppProvider, useApp } from '../state/AppContext'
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

function Harness() {
  const { state, dispatch } = useApp()
  useEffect(() => {
    dispatch({ type: 'START_SESSION', task: 'Write intro', playlistId: null, now: Date.now() })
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
})
