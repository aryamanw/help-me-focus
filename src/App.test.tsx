import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the start card prompt', () => {
    render(<App />)
    expect(screen.getByText('What are you doing right now?')).toBeInTheDocument()
  })
})
