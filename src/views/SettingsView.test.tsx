import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import { renderOwned } from '../test/render'

vi.mock('../spotify/iframeApi', () => ({
  loadIframeApi: () => new Promise(() => {}),
}))

function stored() {
  return JSON.parse(localStorage.getItem('help-me-focus') ?? '{}')
}

async function openSettings() {
  const user = userEvent.setup()
  await renderOwned(<App />)
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  return user
}

describe('SettingsView', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('no network')))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('Escape goes back to the timer', async () => {
    const user = await openSettings()
    await user.keyboard('{Escape}')
    expect(screen.getByLabelText('Task')).toBeInTheDocument()
  })

  it('changing work minutes updates settings', async () => {
    const user = await openSettings()
    const input = screen.getByLabelText('Work (min)')
    await user.clear(input)
    await user.type(input, '30')
    expect(stored().settings?.workMin ?? 25).toBe(25)
    await user.tab()
    await waitFor(() => expect(stored().settings.workMin).toBe(30))
  })

  it('out-of-range value is ignored and reverts on blur', async () => {
    const user = await openSettings()
    const input = screen.getByLabelText('Work (min)') as HTMLInputElement
    await user.clear(input)
    await user.type(input, '500')
    expect(input.value).toBe('500')
    expect(stored().settings?.workMin ?? 25).toBe(25)
    await user.tab()
    expect(input.value).toBe('25')
    expect(stored().settings?.workMin ?? 25).toBe(25)
  })

  it('toggles the check-in setting', async () => {
    const user = await openSettings()
    await user.click(screen.getByLabelText('Halfway check-in'))
    await waitFor(() => expect(stored().settings.checkInEnabled).toBe(false))
  })

  it('lists and removes saved playlists', async () => {
    localStorage.setItem(
      'help-me-focus',
      JSON.stringify({
        schemaVersion: 1,
        settings: {},
        playlists: [{ id: 'p1', spotifyUrl: 'u', uri: 'spotify:playlist:x', title: 'Deep Work', coverUrl: null }],
        parkedThoughts: [],
        sessions: [],
        activeSession: null,
      }),
    )
    const user = await openSettings()
    expect(screen.getByText('Deep Work')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    expect(screen.getByText('No saved playlists.')).toBeInTheDocument()
  })

  it('exports a dated json file', async () => {
    const create = vi.fn(() => 'blob:x')
    const revoke = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const user = await openSettings()
    await user.click(screen.getByRole('button', { name: 'Export data' }))
    expect(create).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith('blob:x')
  })

  it('importing malformed file shows error and keeps data', async () => {
    const confirm = vi.fn(() => true)
    vi.stubGlobal('confirm', confirm)
    const user = await openSettings()
    await user.click(screen.getByLabelText('Halfway check-in'))
    await waitFor(() => expect(stored().settings.checkInEnabled).toBe(false))
    const file = new File(['not json'], 'bad.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('Import data'), file)
    expect(await screen.findByRole('alert')).toHaveTextContent('That file is not valid JSON.')
    expect(confirm).not.toHaveBeenCalled()
    expect(stored().settings.checkInEnabled).toBe(false)
  })

  it('importing a file with a malformed record shows an error without confirming or replacing', async () => {
    const confirm = vi.fn(() => true)
    vi.stubGlobal('confirm', confirm)
    const user = await openSettings()
    await user.click(screen.getByLabelText('Halfway check-in'))
    await waitFor(() => expect(stored().settings.checkInEnabled).toBe(false))
    const bad = { schemaVersion: 1, settings: { workMin: 40 }, playlists: [], parkedThoughts: [], sessions: [null] }
    const file = new File([JSON.stringify(bad)], 'bad.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('Import data'), file)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(confirm).not.toHaveBeenCalled()
    expect(stored().settings.checkInEnabled).toBe(false)
    expect(stored().settings.workMin).toBe(25)
  })

  it('importing a valid file replaces data after confirm', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    await openSettings()
    const data = {
      schemaVersion: 1,
      settings: { workMin: 40 },
      playlists: [],
      parkedThoughts: [],
      sessions: [],
      activeSession: null,
    }
    const file = new File([JSON.stringify(data)], 'ok.json', { type: 'application/json' })
    fireEvent.change(screen.getByLabelText('Import data'), { target: { files: [file] } })
    await waitFor(() => expect(stored().settings.workMin).toBe(40))
    expect(screen.getByLabelText('Task')).toBeInTheDocument()
  })

  it('declining the confirm keeps data', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false))
    const user = await openSettings()
    const data = { schemaVersion: 1, settings: { workMin: 40 }, playlists: [], parkedThoughts: [], sessions: [] }
    const file = new File([JSON.stringify(data)], 'ok.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('Import data'), file)
    await waitFor(() => expect(window.confirm).toHaveBeenCalled())
    expect(stored().settings?.workMin ?? 25).toBe(25)
  })
})
