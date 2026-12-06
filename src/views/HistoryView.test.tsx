import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import type { SessionRecord } from '../lib/types'
import { renderOwned } from '../test/render'

vi.mock('../spotify/iframeApi', () => ({
  loadIframeApi: () => new Promise(() => {}),
}))

function seed(sessions: SessionRecord[]) {
  localStorage.setItem(
    'help-me-focus',
    JSON.stringify({
      schemaVersion: 1,
      settings: {},
      playlists: [],
      parkedThoughts: [],
      sessions,
      activeSession: null,
    }),
  )
}

describe('HistoryView', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('no network')))
  })

  it('shows empty state', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'History' }))
    expect(screen.getByText('History · last 30 days')).toBeInTheDocument()
    expect(screen.getByText('No sessions yet. Your patterns will show up here.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '← Back' }))
    expect(screen.getByLabelText('Task')).toBeInTheDocument()
  })

  it('Escape goes back to the timer', async () => {
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'History' }))
    await user.keyboard('{Escape}')
    expect(screen.getByLabelText('Task')).toBeInTheDocument()
  })

  it('shows a populated tile', async () => {
    const now = Date.now()
    seed([
      {
        id: 'a', task: 't', startedAt: now - 3600_000, endedAt: now, plannedMinutes: 25,
        focusedMs: 90 * 60_000, completed: true, reflection: 'stayed', awayMs: 0, awayCount: 0, playlistId: null,
      },
    ])
    const user = userEvent.setup()
    await renderOwned(<App />)
    await user.click(screen.getByRole('button', { name: 'History' }))
    expect(screen.getByText('1h 30m')).toBeInTheDocument()
    expect(screen.getByText('Drift by session length')).toBeInTheDocument()
  })
})
