import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import { INVALID_LINK_MSG } from '../lib/playlist'

vi.mock('../spotify/iframeApi', () => ({
  loadIframeApi: () => new Promise(() => {}),
}))

describe('StartView', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('no network')))
  })

  it('Start disabled until task entered', async () => {
    const user = userEvent.setup()
    render(<App />)
    const start = screen.getByRole('button', { name: 'Start' })
    expect(start).toBeDisabled()
    await user.type(screen.getByLabelText('Task'), '   ')
    expect(start).toBeDisabled()
    await user.type(screen.getByLabelText('Task'), 'Write')
    expect(start).toBeEnabled()
  })

  it('Start dispatches START_SESSION and shows focus view', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.type(screen.getByLabelText('Task'), 'Write intro')
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.getByText('25:00')).toBeInTheDocument()
    expect(screen.getByText('Write intro')).toBeInTheDocument()
  })

  it('invalid link shows message', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.type(screen.getByLabelText('Paste a Spotify playlist or album link'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(await screen.findByText(INVALID_LINK_MSG)).toBeInTheDocument()
  })

  it('adding a valid link selects it in the dropdown', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ title: 'Lofi Beats', thumbnail_url: 'x.jpg' }),
      }),
    )
    const user = userEvent.setup()
    render(<App />)
    await user.type(
      screen.getByLabelText('Paste a Spotify playlist or album link'),
      'https://open.spotify.com/playlist/abc123',
    )
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(await screen.findByRole('option', { name: 'Lofi Beats' })).toBeInTheDocument()
    expect(screen.getByLabelText('Playlist')).toHaveDisplayValue('Lofi Beats')
  })

  it('Enter in the paste box adds the link and does not start the session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ title: 'Lofi Beats' }) }),
    )
    const user = userEvent.setup()
    render(<App />)
    await user.type(screen.getByLabelText('Task'), 'Write')
    await user.type(
      screen.getByLabelText('Paste a Spotify playlist or album link'),
      'https://open.spotify.com/playlist/abc123{Enter}',
    )
    expect(await screen.findByRole('option', { name: 'Lofi Beats' })).toBeInTheDocument()
    expect(screen.getByText('What are you doing right now?')).toBeInTheDocument()
    expect(screen.queryByText('25:00')).not.toBeInTheDocument()
  })
})
