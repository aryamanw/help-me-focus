import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'

vi.mock('./spotify/iframeApi', () => ({
  loadIframeApi: () => new Promise(() => {}),
}))

describe('App', () => {
  beforeEach(() => localStorage.clear())

  it('opens straight onto the idle focus screen', () => {
    render(<App />)
    expect(screen.getByLabelText('Task')).toBeInTheDocument()
  })
})
