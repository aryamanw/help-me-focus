import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProvider, useApp } from '../state/AppContext'
import { INVALID_LINK_MSG } from '../lib/playlist'
import { loadData, saveData } from '../lib/storage'
import CornerNav from './CornerNav'
import ParkedPopover from './ParkedPopover'
import PlaylistPopover from './PlaylistPopover'
import Popover from './Popover'
import { renderOwned } from '../test/render'

function seed(patch: Partial<ReturnType<typeof loadData>>) {
  saveData({ ...loadData(), ...patch })
}

const lofi = {
  id: 'p1',
  spotifyUrl: 'https://open.spotify.com/playlist/abc',
  uri: 'spotify:playlist:abc',
  title: 'Lofi',
  coverUrl: null,
}

function Probe() {
  const { state } = useApp()
  return <div>view:{state.view}</div>
}

describe('popovers', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('PlaylistPopover pick calls onPick', async () => {
    seed({ playlists: [lofi] })
    const onPick = vi.fn()
    await renderOwned(
      <AppProvider>
        <PlaylistPopover open onClose={() => {}} value="p1" onPick={onPick} />
      </AppProvider>,
    )
    expect(screen.getByRole('button', { name: /Lofi/ })).toHaveAttribute('aria-current', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'No music' }))
    expect(onPick).toHaveBeenCalledWith(null)
    await userEvent.click(screen.getByRole('button', { name: /Lofi/ }))
    expect(onPick).toHaveBeenCalledWith('p1')
  })

  it('paste + Enter adds and picks', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ title: 'Chill Mix', thumbnail_url: 'http://x/y.jpg' }),
      })),
    )
    const onPick = vi.fn()
    await renderOwned(
      <AppProvider>
        <PlaylistPopover open onClose={() => {}} value={null} onPick={onPick} />
      </AppProvider>,
    )
    await userEvent.type(
      screen.getByPlaceholderText('Paste a Spotify link'),
      'https://open.spotify.com/playlist/37i9dQZF1DX{Enter}',
    )
    await waitFor(() => expect(onPick).toHaveBeenCalledTimes(1))
    expect(typeof onPick.mock.calls[0][0]).toBe('string')
    expect(await screen.findByRole('button', { name: /Chill Mix/ })).toBeInTheDocument()
  })

  it('invalid link shows message', async () => {
    const onPick = vi.fn()
    await renderOwned(
      <AppProvider>
        <PlaylistPopover open onClose={() => {}} value={null} onPick={onPick} />
      </AppProvider>,
    )
    await userEvent.type(screen.getByPlaceholderText('Paste a Spotify link'), 'nonsense{Enter}')
    expect(await screen.findByText(INVALID_LINK_MSG)).toBeInTheDocument()
    expect(onPick).not.toHaveBeenCalled()
  })

  it('Escape closes popover and does not reach window handler', async () => {
    const onClose = vi.fn()
    const windowKey = vi.fn()
    window.addEventListener('keydown', windowKey)
    await renderOwned(
      <Popover open onClose={onClose} anchor="right" label="Test">
        <button>inside</button>
      </Popover>,
    )
    expect(screen.getByRole('dialog', { name: 'Test' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    window.removeEventListener('keydown', windowKey)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(windowKey).not.toHaveBeenCalled()
  })

  it('outside pointerdown closes', async () => {
    const onClose = vi.fn()
    await renderOwned(
      <div>
        <button>outside</button>
        <Popover open onClose={onClose} anchor="top-left" label="Test">
          <button>inside</button>
        </Popover>
      </div>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'inside' }))
    expect(onClose).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'outside' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('pointerdown on the trigger does not count as outside', async () => {
    const onClose = vi.fn()
    function Host() {
      const ref = useRef<HTMLButtonElement>(null)
      return (
        <div>
          <button ref={ref}>trigger</button>
          <button>other</button>
          <Popover open onClose={onClose} anchor="right" label="Test" triggerRef={ref}>
            <button>inside</button>
          </Popover>
        </div>
      )
    }
    await renderOwned(<Host />)
    await userEvent.click(screen.getByRole('button', { name: 'trigger' }))
    expect(onClose).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'other' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('restores focus to the previously focused element on close', async () => {
    const { rerender } = await renderOwned(
      <div>
        <button>trigger</button>
        <Popover open={false} onClose={() => {}} anchor="right" label="Test">
          <button>inside</button>
        </Popover>
      </div>,
    )
    const trigger = screen.getByRole('button', { name: 'trigger' })
    trigger.focus()
    const ui = (open: boolean) => (
      <div>
        <button>trigger</button>
        <Popover open={open} onClose={() => {}} anchor="right" label="Test">
          <button>inside</button>
        </Popover>
      </div>
    )
    rerender(ui(true))
    expect(screen.getByRole('dialog')).toHaveFocus()
    rerender(ui(false))
    expect(trigger).toHaveFocus()
  })

  it('PlaylistPopover clears link and error when closed', async () => {
    const ui = (open: boolean) => (
      <AppProvider>
        <PlaylistPopover open={open} onClose={() => {}} value={null} onPick={() => {}} />
      </AppProvider>
    )
    const { rerender } = await renderOwned(ui(true))
    await userEvent.type(screen.getByPlaceholderText('Paste a Spotify link'), 'nonsense{Enter}')
    await screen.findByText(INVALID_LINK_MSG)
    rerender(ui(false))
    rerender(ui(true))
    expect(screen.getByPlaceholderText('Paste a Spotify link')).toHaveValue('')
    expect(screen.queryByText(INVALID_LINK_MSG)).not.toBeInTheDocument()
  })

  it('ParkedPopover toggles thought', async () => {
    seed({
      parkedThoughts: [{ id: 't1', text: 'email Sam', createdAt: 1, sessionId: '', done: false }],
    })
    await renderOwned(
      <AppProvider>
        <ParkedPopover open onClose={() => {}} />
      </AppProvider>,
    )
    await userEvent.click(screen.getByRole('checkbox', { name: 'email Sam' }))
    expect(screen.queryByText('email Sam')).not.toBeInTheDocument()
    expect(screen.getByText('Nothing parked.')).toBeInTheDocument()
  })

  it('CornerNav navigates', async () => {
    await renderOwned(
      <AppProvider>
        <CornerNav dimmed={false} />
        <Probe />
      </AppProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByText('view:settings')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'History' }))
    expect(screen.getByText('view:history')).toBeInTheDocument()
  })

  it('CornerNav dimmed disables buttons', async () => {
    await renderOwned(
      <AppProvider>
        <CornerNav dimmed />
      </AppProvider>,
    )
    expect(screen.getByRole('button', { name: 'History' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Settings' })).toBeDisabled()
    expect(screen.getByRole('navigation')).toHaveStyle({ opacity: '0.15' })
  })
})
