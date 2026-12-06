import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import RollingClock from './RollingClock'

const wasTexts = (c: HTMLElement) =>
  [...c.querySelectorAll('[data-was]')].map((e) => e.textContent).join('')

describe('RollingClock', () => {
  it('exposes the full time as text', () => {
    render(<RollingClock text="25:00" rollKey="idle" />)
    expect(screen.getByText('25:00')).toBeInTheDocument()
  })

  it('does not roll on an ordinary tick', () => {
    const { container, rerender } = render(<RollingClock text="24:59" rollKey="s1" />)
    rerender(<RollingClock text="24:58" rollKey="s1" />)
    expect(wasTexts(container)).toBe('')
  })

  it('rolls the whole readout as soon as the session key changes', () => {
    const { container, rerender } = render(<RollingClock text="25:00" rollKey="idle" />)
    rerender(<RollingClock text="25:00" rollKey="s1" />)
    // Every digit rolls into place (same glyph out and in); the colon stays put.
    expect(wasTexts(container)).toBe('2500')
  })

  it('lets ordinary ticks during a roll update in place without starting another', () => {
    const { container, rerender } = render(<RollingClock text="25:00" rollKey="idle" />)
    rerender(<RollingClock text="25:00" rollKey="s1" />)
    rerender(<RollingClock text="24:59" rollKey="s1" />)
    expect(wasTexts(container)).toBe('2500')
    expect(screen.getByText('24:59')).toBeInTheDocument()
  })

  it('rolls when the key and the text change together (back to idle)', () => {
    const { container, rerender } = render(<RollingClock text="13:42" rollKey="s1" />)
    rerender(<RollingClock text="25:00" rollKey="idle" />)
    expect(wasTexts(container)).toBe('1342')
  })
})
