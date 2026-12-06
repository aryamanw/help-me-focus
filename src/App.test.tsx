import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import App from './App'
import { renderOwned } from './test/render'

vi.mock('./spotify/iframeApi', () => ({
  loadIframeApi: () => new Promise(() => {}),
}))

describe('App', () => {
  beforeEach(() => localStorage.clear())

  it('opens straight onto the idle focus screen', async () => {
    await renderOwned(<App />)
    expect(screen.getByLabelText('Task')).toBeInTheDocument()
  })
})
