import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppProvider } from '../state/AppContext'
import StartView from './StartView'

const spotify = vi.hoisted(() => ({
  isPlaying: false, isPreview: false, ready: true, failed: false,
  load: vi.fn(), play: vi.fn(), togglePlay: vi.fn(), pause: vi.fn(), setSlot: vi.fn(),
}))
vi.mock('../spotify/SpotifyProvider', () => ({ useSpotify: () => spotify }))

describe('StartView with no music', () => {
  beforeEach(() => {
    localStorage.clear()
    spotify.pause.mockClear()
    spotify.play.mockClear()
  })

  it('pauses music left over from a previous session', async () => {
    const user = userEvent.setup()
    render(<AppProvider><StartView /></AppProvider>)
    await user.type(screen.getByLabelText('Task'), 'Write')
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(spotify.pause).toHaveBeenCalled()
    expect(spotify.play).not.toHaveBeenCalled()
  })
})
