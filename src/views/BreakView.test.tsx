import { useEffect } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppProvider, useApp } from '../state/AppContext'
import BreakView from './BreakView'
import FocusView from './FocusView'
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
vi.mock('../spotify/SpotifyProvider', () => ({ useSpotify: () => spotify }))

let breakStartOffsetMs = 0
let twoSessions = false

function Harness() {
  const { state, dispatch } = useApp()
  useEffect(() => {
    const t = Date.now()
    dispatch({ type: 'START_SESSION', task: 'Write intro', playlistId: null, now: t })
    if (twoSessions) {
      dispatch({ type: 'PARK', text: 'old thought', now: t })
      dispatch({ type: 'CONFIRM_END', now: t + 1000 })
      dispatch({ type: 'REFLECT', reflection: null, now: t + 1000 })
      dispatch({ type: 'CONTINUE', now: t + 2000 })
    }
    dispatch({ type: 'PARK', text: 'buy milk', now: t })
    dispatch({ type: 'CONFIRM_END', now: t + 3000 })
    dispatch({ type: 'REFLECT', reflection: 'stayed', now: Date.now() - breakStartOffsetMs })
  }, [dispatch])
  if (state.view === 'break') return <BreakView />
  if (state.view === 'focus') return <FocusView />
  return <FocusView />
}

async function setup() {
  await renderOwned(
    <AppProvider>
      <Harness />
    </AppProvider>,
  )
}

describe('BreakView', () => {
  beforeEach(() => {
    localStorage.clear()
    breakStartOffsetMs = 0
    twoSessions = false
  })

  it("shows only this session's parked thoughts", async () => {
    twoSessions = true
    await setup()
    expect(screen.getByLabelText('buy milk')).not.toBeChecked()
    expect(screen.queryByText('old thought')).not.toBeInTheDocument()
    expect(screen.getByText('Unchecked thoughts stay in your parked list.')).toBeInTheDocument()
  })

  it('checking a thought marks it done', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getByLabelText('buy milk'))
    expect(screen.getByLabelText('buy milk')).toBeChecked()
  })

  it('Continue starts work with same task and next session number', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getByRole('button', { name: 'Continue: Write intro' }))
    expect(screen.getByText('Write intro')).toBeInTheDocument()
    expect(screen.getByText(/session 2 of 4/)).toBeInTheDocument()
  })

  it('Enter continues and Space pauses the break', async () => {
    const user = userEvent.setup()
    await setup()
    await user.keyboard(' ')
    expect(screen.getByText('paused')).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(screen.getByText(/session 2 of 4/)).toBeInTheDocument()
  })

  it('start now skips the break into the next session', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getByRole('button', { name: 'start now' }))
    expect(screen.getByText(/session 2 of 4/)).toBeInTheDocument()
  })

  it('switch task returns to the idle screen', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getByRole('button', { name: 'switch task' }))
    expect(screen.queryByText('Break')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Continue/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Task')).toBeInTheDocument()
  })

  it('break end shows "Break\'s over" and stays', async () => {
    breakStartOffsetMs = 6 * 60_000
    await setup()
    expect(screen.getByText("Break's over")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'start now' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continue: Write intro' })).toBeInTheDocument()
  })

  it('Enter on a Tab-focused "switch task" only switches task', async () => {
    const user = userEvent.setup()
    await setup()
    screen.getByRole('button', { name: 'switch task' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.queryByText(/session 2 of 4/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Continue/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Task')).toBeInTheDocument()
  })
})
