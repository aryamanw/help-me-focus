import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppProvider, useApp } from '../state/AppContext'
import type { Action } from '../state/appReducer'
import FocusView from './FocusView'
import App from '../App'
import { INVALID_LINK_MSG } from '../lib/playlist'
import { renderOwned } from '../test/render'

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
vi.mock('../spotify/SpotifyProvider', () => ({
  useSpotify: () => spotify,
  SpotifyProvider: ({ children }: { children: ReactNode }) => children,
}))

let send: (a: Action) => void = () => {}
let startOffsetMs = 0
let harnessPlaylistId: string | null = null
let harnessTask = 'Write intro'
let settingsPatch: Record<string, boolean> = {}

function Harness() {
  const { state, dispatch } = useApp()
  send = dispatch
  useEffect(() => {
    dispatch({ type: 'UPDATE_SETTINGS', patch: settingsPatch })
    dispatch({
      type: 'START_SESSION',
      task: harnessTask,
      playlistId: harnessPlaylistId,
      now: Date.now() - startOffsetMs,
    })
  }, [dispatch])
  if (state.view === 'focus') return <FocusView />
  if (state.view === 'reflection') return <h1>How did that go?</h1>
  return null
}

async function setup() {
  await renderOwned(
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
    harnessTask = 'Write intro'
    spotify.pause.mockClear()
    spotify.play.mockClear()
    spotify.load.mockClear()
  })

  it('pressing N opens park input, Enter saves thought and closes it', async () => {
    const user = userEvent.setup()
    await setup()
    await user.keyboard('n')
    const input = screen.getByLabelText('Park a thought')
    await user.type(input, 'buy milk{Enter}')
    expect(screen.queryByLabelText('Park a thought')).not.toBeInTheDocument()
    const saved = JSON.stringify(Object.values(localStorage))
    expect(saved).toContain('\\"text\\":\\"buy milk\\"')
  })

  it('Esc shows end confirmation; Enter ends to reflection', async () => {
    const user = userEvent.setup()
    await setup()
    await user.keyboard('{Escape}')
    expect(screen.getByText('End session? Enter / Esc')).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(screen.getByText('How did that go?')).toBeInTheDocument()
  })

  it('end-confirm buttons: End session goes to reflection', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getByRole('button', { name: '[Esc] end' }))
    await user.click(screen.getByRole('button', { name: 'End session' }))
    expect(screen.getByText('How did that go?')).toBeInTheDocument()
  })

  it('end-confirm buttons: Keep going cancels', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getByRole('button', { name: '[Esc] end' }))
    await user.click(screen.getByRole('button', { name: 'Keep going' }))
    expect(screen.queryByText('End session? Enter / Esc')).not.toBeInTheDocument()
  })

  it('turntable label gets the full playlist title', async () => {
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
    await setup()
    expect(screen.getByText('Deep Focus Classics')).toBeInTheDocument()
  })

  it('Esc twice cancels the confirmation', async () => {
    const user = userEvent.setup()
    await setup()
    await user.keyboard('{Escape}{Escape}')
    expect(screen.queryByText('End session? Enter / Esc')).not.toBeInTheDocument()
  })

  it('Space toggles paused label and music', async () => {
    seed()
    harnessPlaylistId = 'p1'
    const user = userEvent.setup()
    await setup()
    expect(screen.queryByText(/paused/)).not.toBeInTheDocument()
    await user.keyboard(' ')
    expect(screen.getByText(/paused/)).toBeInTheDocument()
    expect(spotify.pause).toHaveBeenCalled()
    await user.keyboard(' ')
    expect(screen.queryByText(/paused/)).not.toBeInTheDocument()
    expect(spotify.play).toHaveBeenCalled()
  })

  it('resume reloads the playlist then plays so a failed embed retries', async () => {
    seed()
    harnessPlaylistId = 'p1'
    const user = userEvent.setup()
    await setup()
    await user.keyboard(' ')
    spotify.load.mockClear()
    spotify.play.mockClear()
    await user.keyboard(' ')
    expect(spotify.load).toHaveBeenCalledTimes(1)
    expect(spotify.play).toHaveBeenCalledTimes(1)
    expect(spotify.load.mock.invocationCallOrder[0]).toBeLessThan(spotify.play.mock.invocationCallOrder[0])
  })

  it('keeps No music silent after pause and resume', async () => {
    seed()
    const user = userEvent.setup()
    await setup()
    await user.keyboard(' ')
    expect(screen.getByText(/paused/)).toBeInTheDocument()
    expect(spotify.pause).toHaveBeenCalled()
    await user.keyboard(' ')
    expect(screen.queryByText(/paused/)).not.toBeInTheDocument()
    expect(spotify.play).not.toHaveBeenCalled()
  })

  it('keeps a removed playlist silent after pause and resume', async () => {
    seed()
    harnessPlaylistId = 'gone'
    const user = userEvent.setup()
    await setup()
    await user.keyboard(' ')
    await user.keyboard(' ')
    expect(screen.queryByText(/paused/)).not.toBeInTheDocument()
    expect(spotify.play).not.toHaveBeenCalled()
  })

  it('turntable spins when spotify isPlaying', async () => {
    spotify.isPlaying = true
    await setup()
    expect(screen.getByRole('img', { name: 'Turntable, playing' })).toBeInTheDocument()
  })

  it('shows the halfway check-in once elapsed passes half', async () => {
    startOffsetMs = 13 * 60_000
    await setup()
    expect(screen.getByText('Still on it?')).toBeInTheDocument()
  })

  it('does not show the check-in before halfway or when disabled', async () => {
    await setup()
    expect(screen.queryByText('Still on it?')).not.toBeInTheDocument()
  })

  it('does not show the check-in when disabled', async () => {
    startOffsetMs = 13 * 60_000
    settingsPatch = { checkInEnabled: false }
    await setup()
    expect(screen.queryByText('Still on it?')).not.toBeInTheDocument()
  })

  it('shows how long you were away after returning to the tab', async () => {
    await setup()
    const t = Date.now()
    act(() => send({ type: 'TAB_HIDDEN', now: t }))
    act(() => send({ type: 'TAB_VISIBLE', now: t + 6 * 60_000 - 1 }))
    expect(screen.getByText('You were away 6 min')).toBeInTheDocument()
  })

  it('shows the preview hint once and records it as seen', async () => {
    spotify.isPreview = true
    await setup()
    expect(
      screen.getByText('Log into Spotify in this browser for full tracks.'),
    ).toBeInTheDocument()
    expect(JSON.stringify(Object.values(localStorage))).toContain('\\"previewHintSeen\\":true')
  })

  it('shows no task text when the task is empty while running', async () => {
    harnessTask = ''
    await setup()
    expect(screen.getByText('25:00')).toBeInTheDocument()
    expect(screen.queryByLabelText('Task')).not.toBeInTheDocument()
  })
})

const PL = {
  id: 'p1', spotifyUrl: 'u', uri: 'spotify:playlist:p1', title: 'Lofi Beats', coverUrl: null,
}

function stored() {
  return JSON.parse(localStorage.getItem('help-me-focus') ?? '{}')
}

function seed(extra: Record<string, unknown> = {}) {
  localStorage.setItem(
    'help-me-focus',
    JSON.stringify({ schemaVersion: 1, playlists: [PL], parkedThoughts: [], sessions: [], ...extra }),
  )
}

describe('idle focus screen', () => {
  beforeEach(() => {
    localStorage.clear()
    spotify.isPlaying = false
    spotify.isPreview = false
    spotify.pause.mockClear()
    spotify.play.mockClear()
    spotify.load.mockClear()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('no network')))
  })

  it('opens on idle screen with 25:00 and the optional task line', async () => {
    await renderOwned(<App />)
    expect(screen.queryByText('What are you doing right now?')).not.toBeInTheDocument()
    expect(screen.getByText('25:00')).toBeInTheDocument()
    const input = screen.getByLabelText('Task')
    expect(input).toHaveAttribute('placeholder', "what's this one for? (optional)")
    expect(input).not.toHaveFocus()
    expect(screen.getByRole('button', { name: 'space · start' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose music' })).toBeInTheDocument()
  })

  it('Space on idle starts session with empty task', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.keyboard(' ')
    expect(screen.queryByLabelText('Task')).not.toBeInTheDocument()
    expect(screen.getByText(/session 1 of/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose music' })).not.toBeInTheDocument()
  })

  it('clicking the hint starts the session', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'space · start' }))
    expect(screen.getByText(/session 1 of/)).toBeInTheDocument()
  })

  it('typing a task then Enter starts with that task', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.type(screen.getByLabelText('Task'), '  Write intro {Enter}')
    expect(screen.getByText('Write intro')).toBeInTheDocument()
    expect(screen.getByText(/session 1 of/)).toBeInTheDocument()
  })

  it('typing space/n/t in task input does not start, park or refocus', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    const input = screen.getByLabelText('Task')
    await user.click(input)
    await user.keyboard('a n t b')
    expect(input).toHaveValue('a n t b')
    expect(screen.getByRole('button', { name: 'space · start' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Park a thought')).not.toBeInTheDocument()
    expect(screen.queryByText(/parked/)).not.toBeInTheDocument()
  })

  it('T focuses the task input without typing a t', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.keyboard('t')
    expect(screen.getByLabelText('Task')).toHaveFocus()
    expect(screen.getByLabelText('Task')).toHaveValue('')
  })

  it('Space with no playlist calls spotify.pause and not play', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.keyboard(' ')
    expect(spotify.pause).toHaveBeenCalled()
    expect(spotify.play).not.toHaveBeenCalled()
  })

  it('Space with a remembered playlist plays it', async () => {
    seed({ settings: { lastPlaylistId: 'p1' } })
    const user = userEvent.setup()
    await renderOwned(<App />)
    expect(spotify.load).toHaveBeenCalledWith('spotify:playlist:p1')
    await user.keyboard(' ')
    expect(spotify.play).toHaveBeenCalled()
    expect(stored().activeSession.playlistId).toBe('p1')
  })

  it('clicking the record opens the playlist popover, picking loads without play and persists lastPlaylistId', async () => {
    seed()
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'Choose music' }))
    await user.click(screen.getByRole('button', { name: 'Lofi Beats' }))
    expect(spotify.load).toHaveBeenCalledWith('spotify:playlist:p1')
    expect(spotify.play).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'Playlists' })).not.toBeInTheDocument()
    expect(stored().settings.lastPlaylistId).toBe('p1')
    expect(screen.getByText('Lofi Beats')).toBeInTheDocument()
  })

  it('No music pauses and clears lastPlaylistId', async () => {
    seed({ settings: { lastPlaylistId: 'p1' } })
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'Choose music' }))
    await user.click(screen.getByRole('button', { name: 'No music' }))
    expect(spotify.pause).toHaveBeenCalled()
    expect(stored().settings.lastPlaylistId).toBeNull()
  })

  it('paste a link and Enter adds the playlist, selects it, and does not start', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ title: 'Lofi Beats', thumbnail_url: 'x.jpg' }) }),
    )
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'Choose music' }))
    await user.type(screen.getByLabelText('Paste a Spotify link'), 'https://open.spotify.com/playlist/abc123{Enter}')
    await waitFor(() => expect(spotify.load).toHaveBeenCalledWith('spotify:playlist:abc123'))
    expect(screen.getByRole('button', { name: 'space · start' })).toBeInTheDocument()
    expect(stored().settings.lastPlaylistId).toBe(stored().playlists[0].id)
  })

  it('invalid link shows message', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'Choose music' }))
    await user.type(screen.getByLabelText('Paste a Spotify link'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(await screen.findByText(INVALID_LINK_MSG)).toBeInTheDocument()
  })

  it('end session, reflection, break, switch task returns to idle with clock reset and empty task line', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.type(screen.getByLabelText('Task'), 'Write{Enter}')
    await user.keyboard('{Escape}{Enter}')
    await user.click(screen.getByRole('button', { name: 'skip' }))
    await user.click(await screen.findByRole('button', { name: 'switch task' }))
    expect(screen.getByText('25:00')).toBeInTheDocument()
    expect(screen.getByLabelText('Task')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'space · start' })).toBeInTheDocument()
  })

  it('the Spotify slot is the same element, in the same place, idle and running', async () => {
    const user = userEvent.setup()
    const { container } = await renderOwned(<App />)
    const slot = container.querySelector('.focus__slot')
    const before = Array.from(slot!.parentElement!.parentElement!.children).indexOf(slot!.parentElement!)
    await user.keyboard(' ')
    expect(container.querySelector('.focus__slot')).toBe(slot)
    expect(slot!.previousElementSibling).toHaveClass('focus__deck')
    expect(Array.from(slot!.parentElement!.parentElement!.children).indexOf(slot!.parentElement!)).toBe(before)
  })

  it('CornerNav dimmed while running', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    expect(screen.getByRole('button', { name: 'History' })).toBeEnabled()
    await user.keyboard(' ')
    expect(screen.getByRole('button', { name: 'History' })).toBeDisabled()
    expect(screen.getByRole('navigation', { name: 'App' })).toHaveStyle({ opacity: '0.15' })
  })

  it('N parks while idle and the parked chip shows 1', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.keyboard('n')
    await user.type(screen.getByLabelText('Park a thought'), 'buy milk{Enter}')
    const chip = screen.getByRole('button', { name: /1 parked/ })
    await user.click(chip)
    expect(screen.getByLabelText('buy milk')).toBeInTheDocument()
  })

  it('Space after picking a playlist by mouse starts the session, not the popover', async () => {
    seed()
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'Choose music' }))
    await user.click(screen.getByRole('button', { name: 'Lofi Beats' }))
    expect(screen.getByRole('button', { name: 'Choose music' })).not.toHaveFocus()
    await user.keyboard(' ')
    expect(screen.getByText(/session 1 of/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Playlists' })).not.toBeInTheDocument()
  })

  it('Space after closing the playlist popover with Escape starts the session', async () => {
    seed()
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'Choose music' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Choose music' })).not.toHaveFocus()
    await user.keyboard(' ')
    expect(screen.getByText(/session 1 of/)).toBeInTheDocument()
  })

  it('Space after closing the parked popover by clicking outside starts the session', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.keyboard('n')
    await user.type(screen.getByLabelText('Park a thought'), 'buy milk{Enter}')
    await user.click(screen.getByRole('button', { name: /1 parked/ }))
    await user.click(document.body)
    expect(screen.getByRole('button', { name: /1 parked/ })).not.toHaveFocus()
    await user.keyboard(' ')
    expect(screen.getByText(/session 1 of/)).toBeInTheDocument()
  })

  it('Space while the popover panel itself has focus neither starts a session nor closes it', async () => {
    seed()
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'Choose music' }))
    expect(screen.getByRole('dialog', { name: 'Playlists' })).toHaveFocus()
    await user.keyboard(' ')
    expect(screen.queryByText(/session 1 of/)).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Playlists' })).toBeInTheDocument()
  })
})
