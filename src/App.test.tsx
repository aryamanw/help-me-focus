import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'

vi.mock('./spotify/iframeApi', () => ({
  loadIframeApi: () => new Promise(() => {}),
}))

describe('App', () => {
  beforeEach(() => localStorage.clear())

  it('renders the start card prompt', () => {
    render(<App />)
    expect(screen.getByText('What are you doing right now?')).toBeInTheDocument()
  })
})
